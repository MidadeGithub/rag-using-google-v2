/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { FileSearchStore, Document, Operation } from '../types';

let ai: GoogleGenAI;
let apiKey: string;

export function initialize(key?: string) {
    // Priority: passed key > process.env.GEMINI_API_KEY > process.env.API_KEY
    let effectiveKey = key || process.env.GEMINI_API_KEY || (process.env as any).API_KEY;
    
    // Ensure it's a valid string and not a literal "undefined" or "null" string
    if (typeof effectiveKey !== 'string' || 
        effectiveKey === "undefined" || 
        effectiveKey === "null" || 
        effectiveKey.trim().length < 10) {
        effectiveKey = "";
    }

    if (!effectiveKey) {
        apiKey = "";
        ai = undefined as any;
    } else {
        apiKey = effectiveKey.trim();
        ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
    }
}

export async function initializeFromBackend(): Promise<boolean> {
    try {
        const response = await fetch("/api/key");
        if (response.ok) {
            const data = await response.json();
            if (data.key) {
                initialize(data.key);
                return true;
            }
        }
    } catch (err) {
        console.error("Failed to fetch key from backend:", err);
    }
    return false;
}

async function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createFileSearchStore(displayName: string = 'Multimodal Catalog'): Promise<FileSearchStore> {
    if (!ai) initialize();
    if (!ai) throw new Error("API key is missing. Please select your API key in the settings.");
    
    try {
        const fileSearchStore = await ai.fileSearchStores.create({
            config: {
                displayName: displayName
            },
        });

        return {
            name: fileSearchStore.name || "",
            displayName: (fileSearchStore as any).displayName || (fileSearchStore as any).display_name || "",
            createTime: fileSearchStore.createTime,
            updateTime: fileSearchStore.updateTime
        } as FileSearchStore;
    } catch (error: any) {
        const msg = (error.message || "").toLowerCase();
        if (msg.includes("404") || msg.includes("not found")) {
            throw new Error("FEATURE_NOT_SUPPORTED");
        }
        if (msg.includes("403") || msg.includes("forbidden") || msg.includes("permission denied")) {
            throw new Error("PERMISSION_DENIED_FEATURE");
        }
        if (msg.includes("api key not valid") || msg.includes("unauthenticated") || msg.includes("401")) {
            throw new Error("API_KEY_INVALID");
        }
        throw error;
    }
}

export async function getFileSearchStore(name: string): Promise<FileSearchStore> {
    if (!ai) throw new Error("Gemini AI not initialized");
    const store = await ai.fileSearchStores.get({ name });
    return {
        name: store.name || "",
        displayName: (store as any).displayName || (store as any).display_name || "",
        createTime: store.createTime,
        updateTime: store.updateTime
    } as FileSearchStore;
}

export async function listFileSearchStores(): Promise<FileSearchStore[]> {
    if (!ai) throw new Error("Gemini AI not initialized. Please ensure your API key is selected.");
    try {
        const fileSearchStoresPager = await ai.fileSearchStores.list({});
        const stores: FileSearchStore[] = [];
        for await (const store of fileSearchStoresPager) {
            stores.push({
                name: store.name,
                displayName: (store as any).displayName || (store as any).display_name || "",
                createTime: store.createTime,
                updateTime: store.updateTime
            });
        }
        return stores;
    } catch (error: any) {
        const msg = (error.message || "").toLowerCase();
        // If it's 404, it likely means the resource type is not found/supported for this key/region
        if (msg.includes("404") || msg.includes("not found")) {
            console.warn("FileSearchStores not found or supported for this API key. Returning empty list.");
            return [];
        }
        if (msg.includes("api key not valid") || msg.includes("unauthenticated") || msg.includes("401")) {
            throw new Error("API_KEY_INVALID");
        }
        throw error;
    }
}

export async function uploadFile(storeName: string, file: File | Blob, displayName: string, onProgress?: (progress: number, msg: string) => void): Promise<void> {
    if (!ai) initialize();
    if (!ai) throw new Error("Gemini AI not initialized");
    
    try {
        console.log(`Starting upload to store: ${storeName}, file: ${displayName}, type: ${file instanceof File ? file.type : (file instanceof Blob ? file.type : 'Unknown')}`);
        onProgress?.(10, "Initiating secure transfer...");
        
        // Ensure it's a File object, as Blobs might cause 500 errors if the SDK expects a filename
        let uploadableFile = file;
        let mimeType = file.type;
        
        // Ensure proper mime type if missing
        if (!mimeType) {
            const ext = displayName.split('.').pop()?.toLowerCase();
            if (ext === 'pdf') mimeType = 'application/pdf';
            else if (ext === 'txt') mimeType = 'text/plain';
            else if (ext === 'csv') mimeType = 'text/csv';
            else mimeType = 'application/octet-stream';
        }

        if (typeof window !== 'undefined' && typeof window.File !== 'undefined' && !(file instanceof window.File)) {
            uploadableFile = new window.File([file], displayName || 'upload', { type: mimeType });
        }

        // Use a heartbeat to show activity while the SDK handles the upload
        const heartbeat = setInterval(() => {
            onProgress?.(15, "Uploading file to Gemini infrastructure... (large files may take a minute)");
        }, 5000);

        let operation;
        try {
            operation = await ai.fileSearchStores.uploadToFileSearchStore({
                file: uploadableFile,
                fileSearchStoreName: storeName,
                config: { displayName } // Note: we can't pass mimeType here in version 1.0 of the SDK
            });
        } catch (err: any) {
            console.warn(`uploadToFileSearchStore failed (${err.message}). Attempting split upload fallback...`);
            
            // Fallback: upload file first, then import to store. This avoids the 500 bug for some mime types.
            const uploadedFile = await ai.files.upload({
                file: uploadableFile,
                config: { displayName, mimeType: mimeType || 'text/plain' }
            });
            
            operation = await ai.fileSearchStores.importFile({
                fileSearchStoreName: storeName,
                fileName: uploadedFile.name
            });
        } finally {
            clearInterval(heartbeat);
        }

        console.log("Upload operation created:", operation.name);
        onProgress?.(40, "Handshaking complete. Starting neural indexing...");
        
        let pollCount = 0;
        while (!operation.done) {
            await delay(3000);
            pollCount++;
            operation = await ai.operations.get({ operation });
            
            // Artificial progress for processing phase (40% -> 95%)
            const processingProgress = Math.min(40 + (pollCount * 5), 95);
            onProgress?.(processingProgress, `Indexing knowledge... ${processingProgress}%`);
            
            console.log(`Operation status: ${operation.done ? 'DONE' : 'IN_PROGRESS'}`);
        }

        if (operation.error) {
            console.error("Operation finished with error:", operation.error);
            throw new Error(`Upload failed: ${operation.error.message}`);
        }
        
        onProgress?.(100, "Processing complete!");
        console.log("Upload and processing completed successfully.");
    } catch (error: any) {
        console.error("Error in uploadFile:", error);
        throw error;
    }
}

export async function listDocuments(storeName: string): Promise<Document[]> {
    if (!ai) throw new Error("Gemini AI not initialized");
    try {
        const documentsPager = await ai.fileSearchStores.documents.list({ parent: storeName });
        const docs: Document[] = [];
        for await (const doc of documentsPager) {
            docs.push({
                name: doc.name,
                displayName: (doc as any).displayName || (doc as any).display_name || "",
                mimeType: (doc as any).mimeType || (doc as any).mime_type
            });
        }
        return docs;
    } catch (error) {
        console.error("Error listing documents:", error);
        return [];
    }
}

export async function deleteDocument(docName: string): Promise<void> {
    if (!ai) initialize();
    if (!ai) throw new Error("Gemini AI not initialized");
    
    console.log("Deleting document via SDK:", docName);
    await ai.fileSearchStores.documents.delete({ 
        name: docName,
        config: { force: true }
    });
    console.log("Document deleted successfully");
}

export async function deleteStore(storeName: string): Promise<void> {
    if (!ai) initialize();
    if (!ai) throw new Error("Gemini AI not initialized");
    
    console.log("Deleting store via SDK:", storeName);
    await ai.fileSearchStores.delete({
        name: storeName,
        config: { force: true }
    });
    console.log("Store deleted successfully");
}

const SYSTEM_INSTRUCTION = `You are a strict knowledge assistant with access to a library of documents via the File Search tool. 

STRICT OPERATING RULES:
1. ONLY answer questions using information explicitly found in the provided documents.
2. If the answer is NOT in the documents, you MUST say exactly: "I apologize, but this information is not available in my library." (Arabic: "أعتذر، هذه المعلومات غير متوفرة في مكتبتي.")
3. DO NOT use your general world knowledge or hallucinate facts.
4. DO NOT provide outside context even if you know the answer from your training data.
5. If the user's query is completely unrelated to the content of the documents, politely inform them that you can only answer questions based on the uploaded files.
6. When possible, mention which document you are referencing.

قواعد صارمة:
- أجب فقط بناءً على المعلومات المتوفرة في المستندات المرفقة.
- إذا لم تكن الإجابة موجودة، قل بوضوح: "أعتذر، هذه المعلومات غير متوفرة في مكتبتي."
- لا تستخدم معلوماتك العامة تحت أي ظرف.`;

export async function chatWithLibrary(storeName: string, query: string, history: any[]): Promise<{ text: string, groundingChunks?: any[] }> {
    if (!ai) throw new Error("Gemini AI not initialized");
    
    // Map history to Gemini format
    const contents = history.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: msg.parts
    }));
    
    // Add current query
    contents.push({
        role: 'user',
        parts: [{ text: query }]
    });

    const response: GenerateContentResponse = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents,
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ fileSearch: { fileSearchStoreNames: [storeName] } }]
        }
    });

    return {
        text: response.text,
        groundingChunks: response.candidates?.[0]?.groundingMetadata?.groundingChunks
    };
}

export async function* chatWithLibraryStream(storeName: string, query: string, history: any[]) {
    if (!ai) throw new Error("Gemini AI not initialized");
    
    // Map history to Gemini format
    const contents = history.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: msg.parts
    }));
    
    // Add current query
    contents.push({
        role: 'user',
        parts: [{ text: query }]
    });

    const responseStream = await ai.models.generateContentStream({
        model: "gemini-3.1-flash-lite-preview",
        contents,
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            tools: [{ fileSearch: { fileSearchStoreNames: [storeName] } }]
        }
    });

    for await (const chunk of responseStream) {
        yield {
            text: chunk.text || "",
            groundingChunks: chunk.candidates?.[0]?.groundingMetadata?.groundingChunks,
            usageMetadata: chunk.usageMetadata
        };
    }
}

function createWavHeader(dataLength: number, sampleRate: number = 24000) {
    const buffer = new ArrayBuffer(44);
    const view = new DataView(buffer);
    
    const writeString = (view: DataView, offset: number, string: string) => {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    };

    // RIFF chunk descriptor
    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true); // file length - 8
    writeString(view, 8, 'WAVE');
    
    // fmt sub-chunk
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // Subchunk1Size (16 for PCM)
    view.setUint16(20, 1, true); // AudioFormat (1 for PCM)
    view.setUint16(22, 1, true); // NumChannels
    view.setUint32(24, sampleRate, true); // SampleRate
    view.setUint32(28, sampleRate * 2, true); // ByteRate (SampleRate * NumChannels * BitsPerSample/8)
    view.setUint16(32, 2, true); // BlockAlign (NumChannels * BitsPerSample/8)
    view.setUint16(34, 16, true); // BitsPerSample
    
    // data sub-chunk
    writeString(view, 36, 'data');
    view.setUint32(40, dataLength, true);
    
    return buffer;
}

export async function generateSpeechUrl(text: string): Promise<string> {
    if (!ai) throw new Error("Gemini AI not initialized");
    
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("No audio data returned");
    
    const binary = atob(base64Audio);
    const pcmBytes = new Uint8Array(binary.length);
    for(let i=0; i<binary.length; i++) {
        pcmBytes[i] = binary.charCodeAt(i);
    }
    
    const wavHeader = createWavHeader(pcmBytes.length, 24000);
    const wavBuffer = new Uint8Array(wavHeader.byteLength + pcmBytes.length);
    wavBuffer.set(new Uint8Array(wavHeader), 0);
    wavBuffer.set(pcmBytes, wavHeader.byteLength);
    
    const blob = new Blob([wavBuffer], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
}

export async function uploadFromUrl(storeName: string, url: string, fileName: string, onProgress?: (progress: number, msg: string) => void): Promise<void> {
    onProgress?.(5, "Fetching sample file...");
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch file from ${url}`);
    const blob = await response.blob();
    await uploadFile(storeName, blob, fileName, onProgress);
}
