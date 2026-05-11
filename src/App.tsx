import React, { useState, useEffect, useCallback } from 'react';
import { AppStatus, ChatMessage, FileSearchStore, Document, SampleFile } from './types';
import * as geminiService from './services/geminiService';
import Spinner from './components/Spinner';
import ChatScreen from './components/ChatScreen';
import LibraryScreen from './components/LibraryScreen';

declare global {
  interface AIStudio {
    openSelectKey: () => Promise<void>;
    hasSelectedApiKey: () => Promise<boolean>;
  }
  interface Window {
    aistudio?: AIStudio;
  }
}

const App: React.FC = () => {
    const [status, setStatus] = useState<AppStatus>(AppStatus.Initializing);
    const [allStores, setAllStores] = useState<FileSearchStore[]>([]);
    const [activeStore, setActiveStore] = useState<FileSearchStore | null>(null);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Progress states
    const [uploadingDocs, setUploadingDocs] = useState<Record<string, { progress: number, message: string, indeterminate?: boolean }>>({});

    const checkApiKey = useCallback(async () => {
        // First check if it's already in the environment (injected as a secret)
        const envKey = process.env.GEMINI_API_KEY || (process.env as any).API_KEY;
        if (envKey && envKey !== "undefined" && envKey !== "null" && envKey.length > 10) {
            return true;
        }

        // Try backend initialization (for published apps with secrets)
        const initialized = await geminiService.initializeFromBackend();
        if (initialized) {
            return true;
        }

        return false;
    }, []);

    const fetchDocuments = async (storeName: string) => {
        try {
            const docs = await geminiService.listDocuments(storeName);
            setDocuments(docs);
        } catch (err) {
            console.error("Failed to fetch documents", err);
        }
    };

    const fetchAllStores = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            geminiService.initialize();
            const stores = await geminiService.listFileSearchStores();
            setAllStores(stores);
            setStatus(AppStatus.Library);
        } catch (err) {
            console.error("Failed to list stores:", err);
            const msg = err instanceof Error ? err.message : String(err);
            setError(`Failed to load libraries: ${msg}`);
            setStatus(AppStatus.Error);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        const init = async () => {
            const hasKey = await checkApiKey();
            if (isMounted) {
                if (hasKey) {
                    await fetchAllStores();
                } else {
                    setError("Gemini API key not found in environment. Please ensure GEMINI_API_KEY is set in your environment variables.");
                    setStatus(AppStatus.Error);
                }
            }
        };
        init();
        return () => { isMounted = false; };
    }, [checkApiKey, fetchAllStores]);

    const handleSelectStore = async (store: FileSearchStore) => {
        setActiveStore(store);
        setDocuments([]);
        setChatHistory([]);
        setStatus(AppStatus.Chatting);
        await fetchDocuments(store.name);
    };

    const handleCreateStore = async (displayName: string) => {
        setIsLoading(true);
        try {
            geminiService.initialize();
            await geminiService.createFileSearchStore(displayName);
            await fetchAllStores();
        } catch (err) {
            console.error("Create library failed:", err);
            const msg = err instanceof Error ? err.message : String(err);
            if (msg === "PERMISSION_DENIED_FEATURE") {
                alert("Permission Denied: The 'Generative AI (Semantic Retriever)' API must be enabled for this API key in the Google Cloud Console.\n\nخطأ: يجب تفعيل 'Generative AI (Semantic Retriever) API' لمفتاح الـ API المستخدم.");
            } else {
                alert(`Create library failed: ${msg}`);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteStoreFromLibrary = async (storeName: string) => {
        setIsLoading(true);
        try {
            await geminiService.deleteStore(storeName);
            await fetchAllStores();
        } catch (err) {
            console.error("Store deletion failed:", err);
            alert(`Deletion failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleUpload = async (file: File) => {
        if (!activeStore) return;
        
        setUploadingDocs(prev => ({
            ...prev,
            [file.name]: { progress: 0, message: "Starting upload...", indeterminate: true }
        }));

        try {
            await geminiService.uploadFile(
                activeStore.name,
                file,
                file.name,
                (progress, message, indeterminate) => {
                    setUploadingDocs(prev => ({
                        ...prev,
                        [file.name]: { progress, message, indeterminate }
                    }));
                }
            );
            await fetchDocuments(activeStore.name);
        } catch (err) {
            alert(`Upload failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setUploadingDocs(prev => {
                const next = { ...prev };
                delete next[file.name];
                return next;
            });
        }
    };

    const handleAddSample = async (sample: SampleFile) => {
        if (!activeStore) return;
        
        setUploadingDocs(prev => ({
            ...prev,
            [sample.name]: { progress: 0, message: "Initializing sample...", indeterminate: true }
        }));

        try {
            await geminiService.uploadFromUrl(
                activeStore.name,
                sample.url,
                sample.name,
                (progress, message, indeterminate) => {
                    setUploadingDocs(prev => ({
                        ...prev,
                        [sample.name]: { progress, message, indeterminate }
                    }));
                }
            );
            await fetchDocuments(activeStore.name);
        } catch (err) {
            console.error(`Sample upload failed for ${sample.name}:`, err);
            alert(`Sample upload failed: ${err instanceof Error ? err.message : String(err)}. Note: External URLs may fail due to CORS restrictions.`);
        } finally {
            setUploadingDocs(prev => {
                const next = { ...prev };
                delete next[sample.name];
                return next;
            });
        }
    };

    const handleDeleteDoc = async (docName: string) => {
        console.log("handleDeleteDoc triggered for:", docName);
        try {
            await geminiService.deleteDocument(docName);
            await fetchDocuments(activeStore!.name);
        } catch (err) {
            console.error("Delete document failed:", err);
            alert(`Delete failed: ${err instanceof Error ? err.message : String(err)}`);
        }
    };

    const handleDeleteStore = async () => {
        console.log("handleDeleteStore triggered. ActiveStore:", activeStore?.name);
        if (!activeStore) {
            console.warn("handleDeleteStore called but activeStore is null");
            return;
        }
        
        setIsLoading(true);
        try {
            await geminiService.deleteStore(activeStore.name);
            console.log("Store deleted successfully, resetting state...");
            setActiveStore(null);
            setDocuments([]);
            await fetchAllStores();
        } catch (err) {
            console.error("Store deletion failed in App.tsx:", err);
            alert(`Store deletion failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleBackToLibrary = () => {
        setActiveStore(null);
        setDocuments([]);
        setChatHistory([]);
        setStatus(AppStatus.Library);
    };

    const handleClearChat = () => {
        setChatHistory([]);
    };

    const handleSendMessage = async (msg: string) => {
        if (!activeStore) return;
        const userMsg: ChatMessage = { role: 'user', parts: [{ text: msg }] };
        setChatHistory(prev => [...prev, userMsg]);
        setIsChatLoading(true);
        
        // Add initial model message for streaming
        const modelMsgPlaceholder: ChatMessage = { role: 'model', parts: [{ text: '' }] };
        setChatHistory(prev => [...prev, modelMsgPlaceholder]);

        try {
            const stream = geminiService.chatWithLibraryStream(activeStore.name, msg, chatHistory);
            let fullText = "";
            
            for await (const chunk of stream) {
                if (chunk.text) {
                    fullText += chunk.text;
                }
                
                setChatHistory(prev => {
                    const next = [...prev];
                    const lastMsg = next[next.length - 1];
                    if (lastMsg && lastMsg.role === 'model') {
                        lastMsg.parts[0].text = fullText;
                        if (chunk.groundingChunks) {
                            lastMsg.groundingChunks = chunk.groundingChunks;
                        }
                    }
                    return next;
                });
            }
        } catch (err: any) {
            console.error("Chat error:", err);
            const msgBody = err.message || String(err);
            let friendlyError = "I encountered an error while processing your request.";
            
            if (msgBody.toLowerCase().includes("quota")) {
                friendlyError = "API Quota exceeded. Please try again in a few minutes.";
            } else if (msgBody.toLowerCase().includes("safety")) {
                friendlyError = "The response was blocked by safety filters.";
            } else if (msgBody.toLowerCase().includes("not found")) {
                friendlyError = "Model or resource not found. Check your configuration.";
            }

            const errorMsg: ChatMessage = { 
                role: 'model', 
                parts: [{ text: `⚠️ **Error:** ${friendlyError}\n\n*Technical details: ${msgBody}*` }] 
            };
            setChatHistory(prev => [...prev.slice(0, -1), errorMsg]);
        } finally {
            setIsChatLoading(false);
        }
    };

    const renderContent = () => {
        switch (status) {
            case AppStatus.Initializing:
                return (
                    <div className="h-screen flex flex-col items-center justify-center gap-6">
                        <div className="relative">
                            <div className="absolute inset-0 bg-google-blue/20 blur-3xl rounded-full" />
                            <Spinner />
                        </div>
                        <div className="text-center">
                            <p className="font-bold text-slate-800 text-lg">Waking up Catalog...</p>
                            <p className="text-xs text-slate-400 font-mono tracking-widest uppercase mt-1">Checking your project</p>
                        </div>
                    </div>
                );
            case AppStatus.Library:
                return (
                    <LibraryScreen 
                        stores={allStores}
                        onSelectStore={handleSelectStore}
                        onCreateStore={handleCreateStore}
                        onDeleteStore={handleDeleteStoreFromLibrary}
                        isLoading={isLoading}
                    />
                );
            case AppStatus.Chatting:
                return (
                    <ChatScreen 
                        history={chatHistory}
                        onSendMessage={handleSendMessage}
                        onBack={handleBackToLibrary}
                        onClear={handleClearChat}
                        isLoading={isChatLoading}
                        activeStoreName={activeStore?.displayName || "Neural Library"}
                        documents={documents}
                        onDeleteDoc={handleDeleteDoc}
                        onUpload={handleUpload}
                        onAddSample={handleAddSample}
                        onDeleteStore={handleDeleteStore}
                        uploadingDocs={uploadingDocs}
                        isLoadingStore={isLoading}
                    />
                );
            case AppStatus.Error:
                const isPermissionError = error?.includes("PERMISSION_DENIED_FEATURE") || error?.includes("Forbidden");
                const displayError = isPermissionError 
                    ? "Access Denied. You need to enable the 'Generative AI (Semantic Retriever) API' in your Google Cloud Project to use the Library feature.\n(يجب تفعيل خاصية Semantic Retriever في مشروع Google Cloud الخاص بك)"
                    : error;

                return (
                    <div className="h-screen flex flex-col items-center justify-center p-8 text-center">
                        <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center text-google-red mb-6">
                            <span className="text-4xl font-bold text-red-600">!</span>
                        </div>
                        <h2 className="text-2xl font-bold mb-2">Oops! Something went wrong</h2>
                        <p className="text-slate-600 mb-8 max-w-md whitespace-pre-wrap">{displayError}</p>
                        <button 
                            onClick={() => window.location.reload()}
                            className="bg-slate-900 text-white px-6 py-3 rounded-xl font-medium hover:bg-slate-800 transition-all active:scale-95 shadow-lg"
                        >
                            Reload Application
                        </button>
                    </div>
                );
        }
    };

    return (
        <div className="min-h-screen font-sans selection:bg-google-blue selection:text-white">
            {renderContent()}
        </div>
    );
};

export default App;
