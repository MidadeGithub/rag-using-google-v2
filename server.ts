import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Larger JSON limit for chat histories
  app.use(express.json({ limit: "10mb" }));

  // Gemini Setup
  const getApiKey = () => process.env.GEMINI_API_KEY || process.env.API_KEY;

  const getAI = () => {
    const key = getApiKey();
    if (!key) return null;
    return new GoogleGenAI({ apiKey: key, apiVersion: "v1beta" });
  };

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Retry transient Gemini errors (503/500/429/UNAVAILABLE) with exponential backoff.
  async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 5): Promise<T> {
    let delayMs = 2000;
    for (let i = 1; i <= attempts; i++) {
      try {
        return await fn();
      } catch (err: any) {
        const status = err?.status;
        const msg = String(err?.message || err);
        const transient =
          status === 503 || status === 500 || status === 429 ||
          /unavailable|internal|deadline|rate limit|overloaded/i.test(msg);
        if (!transient || i === attempts) throw err;
        console.warn(`[${label}] transient error (attempt ${i}/${attempts}), retrying in ${delayMs}ms: ${msg.slice(0, 200)}`);
        await sleep(delayMs);
        delayMs = Math.min(delayMs * 2, 30000);
      }
    }
    throw new Error("unreachable");
  }

  // API Routes
  app.get("/api/config", (req, res) => {
    res.json({
      hasKey: !!getApiKey(),
      mode: "fullstack",
    });
  });

  // Proxy-like routes for Gemini operations to keep key on server
  app.post("/api/gemini/chat", async (req, res) => {
    const ai = getAI();
    if (!ai) return res.status(401).json({ error: "Gemini API key not configured on server" });

    const { model, contents, config } = req.body;
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });
      res.json(response);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Large-file upload route. Browser POSTs the raw file body here; server uploads
  // to Gemini via the resumable Files API and then imports it into the file store.
  // This avoids browser-side timeouts on large multipart uploads (e.g. 70MB / 6000-page PDFs).
  app.post(
    "/api/upload",
    express.raw({ type: "*/*", limit: "500mb" }),
    async (req, res) => {
      const ai = getAI();
      if (!ai) return res.status(401).json({ error: "Gemini API key not configured on server" });

      const storeName = (req.query.storeName as string) || "";
      const displayName = (req.query.displayName as string) || "upload";
      const mimeType = (req.headers["content-type"] as string) || "application/octet-stream";

      if (!storeName) return res.status(400).json({ error: "storeName query param is required" });
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: "Empty request body" });
      }

      // Gemini File Search caps documents at 100 MB.
      if (req.body.length > 100 * 1024 * 1024) {
        return res.status(413).json({
          error: `File is ${(req.body.length / 1024 / 1024).toFixed(0)} MB; the File Search limit is 100 MB per document.`,
        });
      }

      try {
        const makeBlob = (type: string) => new Blob([req.body], { type });
        console.log(
          `[upload] ${displayName} (${(req.body.length / 1024 / 1024).toFixed(1)} MB, ${mimeType}) -> ${storeName}`
        );

        // Primary: uploadToFileSearchStore — the documented happy path. It uploads + imports
        // in one shot and the displayName shows up in citations.
        let operation;
        try {
          operation = await withRetry("uploadToFileSearchStore", () =>
            ai.fileSearchStores.uploadToFileSearchStore({
              file: makeBlob(mimeType),
              fileSearchStoreName: storeName,
              config: { displayName },
            })
          );
        } catch (err: any) {
          // Fallback for the odd mime type that the one-shot endpoint rejects:
          // upload via the Files API as text/plain, then import.
          console.warn(`[upload] uploadToFileSearchStore failed (${err?.message}); trying Files API fallback`);
          const uploadedFile = await withRetry("files.upload", () =>
            ai.files.upload({ file: makeBlob("text/plain"), config: { displayName, mimeType: "text/plain" } })
          );
          operation = await withRetry("importFile", () =>
            ai.fileSearchStores.importFile({ fileSearchStoreName: storeName, fileName: uploadedFile.name })
          );
        }
        console.log(`[upload] import operation started: ${operation.name}`);

        res.json({ operation });
      } catch (err: any) {
        console.error("[upload] failed:", err);
        res.status(500).json({ error: err.message || String(err) });
      }
    }
  );

  // Poll an operation's status (operation names contain slashes, so pass as a query param).
  // The SDK's operations.get() needs a live Operation instance, which we can't reconstruct
  // from a name alone — so hit the REST endpoint directly.
  app.get("/api/operations/get", async (req, res) => {
    const key = getApiKey();
    if (!key) return res.status(401).json({ error: "Gemini API key not configured on server" });

    const name = (req.query.name as string) || "";
    if (!name) return res.status(400).json({ error: "name query param is required" });

    try {
      const operation = await withRetry("operations.get", async () => {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/${name}`,
          { headers: { "x-goog-api-key": key } }
        );
        const body = await r.json();
        if (!r.ok) {
          const e: any = new Error(body?.error?.message || `HTTP ${r.status}`);
          e.status = r.status;
          throw e;
        }
        return body;
      });
      res.json(operation);
    } catch (err: any) {
      console.error("[operations/get] failed:", err);
      res.status(502).json({ error: err.message || String(err) });
    }
  });

  app.get("/api/key", (req, res) => {
    // PoC only: chat uses the SDK client-side, so the browser needs the key.
    // Move chat behind a proxy + SSE if you want to harden this.
    const key = getApiKey();
    if (key) {
      res.json({ key });
    } else {
      res.status(404).json({ error: "No key found" });
    }
  });

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer();
