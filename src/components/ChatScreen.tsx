import React, { useRef, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
    Send, 
    ArrowLeft, 
    Bot, 
    User, 
    Sparkles, 
    FileText, 
    FileImage, 
    Search,
    PanelLeftClose,
    PanelLeftIcon,
    Trash2,
    Upload,
    Plus,
    BookOpen,
    AlertCircle,
    Check,
    Info,
    X,
    ExternalLink,
    Play,
    Square,
    Loader2
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github.css';
import { ChatMessage, Document, SampleFile } from '../types';
import Button from './Button';
import Spinner from './Spinner';
import * as geminiService from '../services/geminiService';

interface ChatScreenProps {
    history: ChatMessage[];
    onSendMessage: (msg: string) => void;
    onBack: () => void;
    onClear: () => void;
    isLoading: boolean;
    activeStoreName: string;
    documents: Document[];
    onDeleteDoc: (name: string) => void;
    onUpload: (file: File) => void;
    onAddSample: (sample: SampleFile) => Promise<void>;
    onDeleteStore: () => void;
    uploadingDocs: Record<string, { progress: number, message: string, indeterminate?: boolean }>;
    isLoadingStore?: boolean;
}

const SAMPLE_FILES: SampleFile[] = [
    { name: 'Attention Is All You Need.pdf', url: 'https://arxiv.org/pdf/1706.03762', type: 'paper' },
    { name: 'Gemini Embedding Paper.pdf', url: 'https://arxiv.org/pdf/2503.07891', type: 'paper' },
    { name: 'Neural Network Diagram.png', url: 'https://upload.wikimedia.org/wikipedia/commons/b/b6/Artificial_neural_network.png', type: 'diagram' },
    { name: 'MNIST Digits.png', url: 'https://upload.wikimedia.org/wikipedia/commons/2/27/MnistExamples.png', type: 'diagram' },
    { name: 'Gradient Descent.png', url: 'https://upload.wikimedia.org/wikipedia/commons/7/79/Gradient_descent.png', type: 'diagram' },
    { name: 'Confusion Matrix.png', url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/ConfusionMatrixRedBlue.png', type: 'diagram' }
];

const ProgressBar: React.FC<{ progress: number; indeterminate?: boolean; track?: string }> = ({ progress, indeterminate, track = 'bg-slate-200' }) => (
    <div className={`relative h-1.5 w-full ${track} rounded-full overflow-hidden`}>
        {indeterminate ? (
            <motion.div
                className="absolute top-0 h-full w-1/3 bg-google-blue rounded-full"
                animate={{ left: ['-35%', '100%'] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
            />
        ) : (
            <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(0, Math.min(100, Math.round(progress)))}%` }}
                className="h-full bg-google-blue rounded-full"
            />
        )}
    </div>
);

const ChatScreen: React.FC<ChatScreenProps> = ({ 
    history, 
    onSendMessage, 
    onBack, 
    onClear,
    isLoading,
    activeStoreName,
    documents,
    onDeleteDoc,
    onUpload,
    onAddSample,
    onDeleteStore,
    uploadingDocs,
    isLoadingStore
}) => {
    const uploadingList = Object.entries(uploadingDocs);
    const isUploading = uploadingList.length > 0;
    const [input, setInput] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [showInfo, setShowInfo] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const currentPlayingIndexRef = useRef<number | null>(null);

    const [playingAudioIndex, setPlayingAudioIndex] = useState<number | null>(null);
    const [isAudioLoading, setIsAudioLoading] = useState(false);

    useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
            }
        };
    }, []);

    const handlePlayAudio = async (index: number, text: string) => {
        if (currentPlayingIndexRef.current === index) {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
            }
            currentPlayingIndexRef.current = null;
            setPlayingAudioIndex(null);
            return;
        }

        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }

        currentPlayingIndexRef.current = index;
        setPlayingAudioIndex(index);
        setIsAudioLoading(true);

        try {
            const url = await geminiService.generateSpeechUrl(text);
            if (currentPlayingIndexRef.current === index) {
                const audio = new Audio(url);
                audioRef.current = audio;
                audio.onended = () => {
                    if (currentPlayingIndexRef.current === index) {
                        currentPlayingIndexRef.current = null;
                        setPlayingAudioIndex(null);
                    }
                    URL.revokeObjectURL(url);
                };
                audio.play();
            } else {
                URL.revokeObjectURL(url);
            }
        } catch (err) {
            console.error("Failed to play audio:", err);
            if (currentPlayingIndexRef.current === index) {
                currentPlayingIndexRef.current = null;
                setPlayingAudioIndex(null);
            }
        } finally {
            if (currentPlayingIndexRef.current === index) {
                setIsAudioLoading(false);
            }
        }
    };

    useEffect(() => {
        if (scrollRef.current) {
            if (history.length > 0) {
                scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            } else {
                scrollRef.current.scrollTop = 0;
            }
        }
    }, [history, isLoading]);

    const handleSend = () => {
        if (!input.trim() || isLoading) return;
        onSendMessage(input);
        setInput('');
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const allowedTypes = ['.pdf', '.jpg', '.jpeg', '.png', '.md', '.markdown', '.txt'];
            const fileExtension = file.name.toLowerCase().slice(((file.name.lastIndexOf(".") - 1) >>> 0) + 2);

            if (allowedTypes.includes(`.${fileExtension}`)) {
                onUpload(file);
            } else {
                alert("Supported files: .pdf, .md, .markdown, .txt, .jpg, .png");
            }
        }
    };

    return (
        <div className="flex h-screen bg-slate-50/50 overflow-hidden font-sans relative">
            {/* Background Grid Pattern */}
            <div className="absolute inset-0 z-0 opacity-30 pointer-events-none" 
                 style={{ 
                     backgroundImage: 'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)', 
                     backgroundSize: '40px 40px',
                     maskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)',
                     WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent 100%)'
                 }} 
            />


            {/* Knowledge Sidebar */}
            <AnimatePresence mode="wait">
                {sidebarOpen && (
                    <motion.aside 
                        initial={{ width: 0, opacity: 0 }}
                        animate={{ width: 340, opacity: 1 }}
                        exit={{ width: 0, opacity: 0 }}
                        className="glass border-r border-white/40 flex flex-col z-20 google-shadow relative overflow-hidden"
                    >
                        <div className="p-6 border-b border-white/40 flex items-center justify-between bg-white/30">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2">
                                <BookOpen className="w-4 h-4 text-google-blue" />
                                Knowledge Workspace
                            </h3>
                            <button 
                                onClick={() => setSidebarOpen(false)}
                                className="p-1 hover:bg-slate-100 rounded-md transition-colors"
                            >
                                <PanelLeftClose className="w-4 h-4 text-slate-400" />
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-4 space-y-6">
                            {/* Documents Section */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between px-2">
                                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                        Documents ({documents.length})
                                    </div>
                                    <input 
                                        type="file" 
                                        ref={fileInputRef} 
                                        onChange={handleFileChange} 
                                        accept=".pdf,.md,.markdown,.txt,.jpg,.jpeg,.png"
                                        className="hidden" 
                                    />
                                    <button 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="p-1.5 hover:bg-google-blue/10 text-google-blue rounded-lg transition-colors"
                                        title="Upload New"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="space-y-2">
                                    {documents.length === 0 && !isUploading ? (
                                        <div className="py-8 text-center px-4">
                                            <div className="w-10 h-10 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-2 text-slate-300">
                                                <AlertCircle className="w-5 h-5" />
                                            </div>
                                            <p className="text-[11px] text-slate-400 leading-relaxed">
                                                Your knowledge base is empty. Upload documents and images to start reasoning.
                                            </p>
                                        </div>
                                    ) : (
                                        <>
                                            {/* Currently Uploading Items */}
                                            {uploadingList.map(([name, status]) => (
                                                <div key={name} className="p-3 bg-google-blue/5 border border-google-blue/10 rounded-xl space-y-2">
                                                    <div className="flex items-center gap-2 overflow-hidden">
                                                        <div className="p-1.5 bg-white rounded-lg shrink-0">
                                                            <Upload className="w-3.5 h-3.5 text-google-blue animate-pulse" />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="text-xs font-bold text-slate-700 truncate">{name}</div>
                                                            <div className="text-[10px] text-google-blue font-medium truncate">
                                                                {status.message}{!status.indeterminate ? ` · ${Math.round(status.progress)}%` : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <ProgressBar progress={status.progress} indeterminate={status.indeterminate} />
                                                </div>
                                            ))}

                                            {/* Existing Documents */}
                                            {documents.map((doc) => (
                                                <div 
                                                    key={doc.name}
                                                    className="group flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100"
                                                >
                                                    <div className="flex items-center gap-3 overflow-hidden">
                                                        <div className="shrink-0">
                                                            {(doc.displayName.match(/\.(jpe?g|png|gif|webp)$/i) || (doc.mimeType && doc.mimeType.startsWith('image/'))) ? (
                                                                <div className="p-1.5 bg-red-50 rounded-lg">
                                                                    <FileImage className="w-3.5 h-3.5 text-google-red" />
                                                                </div>
                                                            ) : (
                                                                <div className="p-1.5 bg-blue-50 rounded-lg">
                                                                    <FileText className="w-3.5 h-3.5 text-google-blue" />
                                                                </div>
                                                            )}
                                                        </div>
                                                        <span className="text-sm font-medium text-slate-600 truncate">{doc.displayName}</span>
                                                    </div>
                                                    <button 
                                                        onClick={() => onDeleteDoc(doc.name)}
                                                        className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-50 hover:text-red-500 text-slate-300 rounded-md transition-all shrink-0"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Samples Section - Only visible when library is empty and not uploading */}
                            {documents.length === 0 && !isUploading && (
                                <div className="pt-4 border-t px-2">
                                    <div className="bg-gradient-to-br from-[#1a73e8]/5 to-indigo-50/30 rounded-2xl p-5 border border-[#1a73e8]/10 group hover:border-[#1a73e8]/30 transition-all">
                                        <h4 className="text-xs font-bold text-[#1a73e8] flex items-center gap-2 mb-2">
                                            <Sparkles className="w-3 h-3" />
                                            Sample Collection
                                        </h4>
                                        <p className="text-[11px] text-slate-500/80 mb-4 leading-relaxed font-medium">
                                            Don't have files? Add curated research papers & diagrams to test reasoning.
                                        </p>
                                        <Button
                                            variant="secondary"
                                            className="w-full h-10 bg-gradient-to-r from-[#1a73e8] to-[#4285f4] text-white text-xs font-bold rounded-xl border-none shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
                                            onClick={async () => {
                                                for (const s of SAMPLE_FILES) {
                                                    try {
                                                        await onAddSample(s);
                                                    } catch (err) {
                                                        console.error(`Sample ${s.name} failed:`, err);
                                                    }
                                                }
                                            }}
                                            disabled={isUploading}
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            Add Sample Files
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Destruct Section */}
                        <div className="p-4 border-t bg-slate-50/30">
                            <button 
                                onClick={onDeleteStore}
                                className="group flex items-center justify-center gap-2 w-full p-3 rounded-xl border border-dashed border-slate-200 text-slate-400 hover:border-red-200 hover:text-red-500 hover:bg-red-50/30 transition-all text-[11px] font-bold uppercase tracking-wider disabled:opacity-50"
                                disabled={isLoadingStore || isUploading}
                            >
                                <Trash2 className="w-3 h-3" />
                                Delete File Store
                            </button>
                        </div>
                    </motion.aside>
                )}
            </AnimatePresence>

            {/* Main Chat Content */}
            <div className="flex-1 flex flex-col relative min-w-0 z-10">
                <header className="glass border-b border-white/50 px-6 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
                    <div className="flex items-center gap-4 overflow-hidden">
                        {!sidebarOpen && (
                            <button 
                                onClick={() => setSidebarOpen(true)}
                                className="p-2 hover:bg-slate-100 rounded-full transition-colors shrink-0"
                            >
                                <PanelLeftIcon className="w-5 h-5 text-slate-500" />
                            </button>
                        )}
                        <div className="truncate">
                            <h2 className="font-bold text-slate-800 flex items-center gap-2 truncate">
                                <Sparkles className="w-4 h-4 text-google-yellow" />
                                {activeStoreName}
                            </h2>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                                <span className="w-1.5 h-1.5 rounded-full bg-google-green" />
                                Connected to File Store
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={onBack}
                            className="p-2 text-slate-400 hover:text-google-blue hover:bg-blue-50/50 rounded-full transition-all cursor-pointer mr-2"
                            title="Back to Library"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <button 
                            onClick={() => setShowInfo(true)}
                            className="p-2 text-slate-400 hover:text-google-blue hover:bg-blue-50/50 rounded-full transition-all cursor-pointer group"
                            title="How this works"
                        >
                            <Info className="w-5 h-5" />
                        </button>
                        <button 
                            onClick={onClear}
                            className="flex items-center gap-2 text-[10px] font-mono text-slate-400 bg-slate-50 px-3 py-1.5 rounded-full border hover:bg-red-50 hover:text-red-500 hover:border-red-100 transition-all cursor-pointer group"
                            title="Clear conversation history"
                        >
                            <Trash2 className="w-3 h-3 text-slate-300 group-hover:text-red-400" />
                            Clear Chat
                        </button>
                    </div>
                </header>

                <div 
                    ref={scrollRef}
                    className="flex-1 overflow-y-auto"
                >
                    <div className="max-w-4xl mx-auto p-4 md:p-8 space-y-8">
                        {history.length === 0 ? (
                            <div className="py-12 flex flex-col items-center justify-center text-center space-y-6">
                                <div className="relative">
                                    <div className="absolute inset-0 bg-google-blue/10 blur-3xl rounded-full" />
                                    <div className="relative w-20 h-20 bg-gradient-to-tr from-[#1a73e8] to-[#4285f4] google-shadow rounded-3xl flex items-center justify-center text-white">
                                        <Bot className="w-12 h-12" />
                                    </div>
                                </div>
                                
                                <div className="space-y-4">
                                    <h3 className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight drop-shadow-sm">Chat with your library</h3>
                                    <p className="text-slate-500 font-medium md:text-lg max-w-md mx-auto leading-relaxed">
                                        {documents.length === 0 
                                            ? "Your neural library is ready. Follow these steps to begin." 
                                            : "Ask complex questions about your documents and diagrams. I'll search across all items simultaneously."
                                        }
                                    </p>
                                </div>

                                {documents.length === 0 ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl px-4 mt-4">
                                        {[
                                            { step: "01", title: "Upload Knowledge", desc: "Add Research PDFs or technical diagrams (JPG/PNG)." },
                                            { step: "02", title: "Index Store", desc: "Files are automatically processed by Gemini's neural workspace." },
                                            { step: "03", title: "Query Library", desc: "Ask questions that require cross-document reasoning." },
                                            { step: "04", title: "Get Insights", desc: "Receive detailed answers with multimodal context." }
                                        ].map((item, idx) => (
                                            <motion.div 
                                                initial={{ opacity: 0, y: 10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ delay: idx * 0.1 }}
                                                key={item.step} 
                                                className="p-6 glass hover:bg-white/80 transition-colors border border-white/60 rounded-3xl text-left space-y-2 google-shadow-sm group"
                                            >
                                                <span className="text-[12px] font-black text-google-blue opacity-50 group-hover:opacity-100 transition-opacity">{item.step}</span>
                                                <h4 className="font-bold text-slate-800 text-sm md:text-base">{item.title}</h4>
                                                <p className="text-xs md:text-sm text-slate-500 leading-relaxed">{item.desc}</p>
                                            </motion.div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full max-w-2xl px-4">
                                        {[
                                            "Explain self-attention with the relevant diagram.",
                                            "Which image(s) show handwritten digits?",
                                            "Explain how gradient descent works using the figure.",
                                            "How does Gemini Embedding compare to competition?"
                                        ].map(q => (
                                            <button 
                                                key={q}
                                                onClick={() => onSendMessage(q)}
                                                className="text-sm p-4 bg-white border border-slate-100 rounded-2xl hover:border-google-blue hover:google-shadow transition-all text-slate-600 text-left flex items-start gap-3 group"
                                            >
                                                <Sparkles className="w-4 h-4 text-slate-300 group-hover:text-google-blue shrink-0 mt-0.5" />
                                                <span>{q}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <AnimatePresence initial={false}>
                                {history.map((msg, i) => (
                                    <motion.div
                                        key={i}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                                    >
                                        <div className={`flex gap-4 max-w-[90%] md:max-w-[75%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                                            <div className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center mt-1 ${msg.role === 'user' ? 'bg-slate-100 text-slate-500' : 'bg-gradient-to-tr from-[#1a73e8] to-[#4285f4] text-white shadow-sm'}`}>
                                                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                                            </div>
                                            <div className={`p-5 md:p-6 rounded-3xl ${
                                                msg.role === 'user' 
                                                ? 'bg-slate-900 border-slate-700 border text-white rounded-tr-sm google-shadow-lg' 
                                                : 'glass border border-white/60 rounded-tl-sm google-shadow-sm text-slate-800'
                                            }`}>
                                                <div className="markdown-body text-sm md:text-base leading-relaxed tracking-wide">
                                                    {(msg.parts[0].text || (msg.groundingChunks && msg.groundingChunks.length > 0)) ? (
                                                        <ReactMarkdown
                                                            remarkPlugins={[remarkMath]}
                                                            rehypePlugins={[rehypeKatex, rehypeHighlight]}
                                                            components={{
                                                                p: ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
                                                                ul: ({ children }) => <ul className="list-disc ml-4 mb-4 space-y-1">{children}</ul>,
                                                                ol: ({ children }) => <ol className="list-decimal ml-4 mb-4 space-y-1">{children}</ol>,
                                                                li: ({ children }) => <li className="marker:text-slate-400">{children}</li>,
                                                                h1: ({ children }) => <h1 className="text-xl font-bold mb-4">{children}</h1>,
                                                                h2: ({ children }) => <h2 className="text-lg font-bold mb-3">{children}</h2>,
                                                                h3: ({ children }) => <h3 className="text-md font-bold mb-2">{children}</h3>,
                                                                code: ({ children, className }) => {
                                                                    const isInline = !className;
                                                                    return isInline ? (
                                                                        <code className="bg-slate-100 px-1.5 py-0.5 rounded text-google-blue font-mono text-xs">{children}</code>
                                                                    ) : (
                                                                        <code className={`${className} block bg-slate-50 p-4 rounded-xl border border-slate-100 my-4 overflow-x-auto text-xs font-mono`}>{children}</code>
                                                                    );
                                                                },
                                                                blockquote: ({ children }) => (
                                                                    <blockquote className="border-l-4 border-google-blue/20 pl-4 py-1 italic text-slate-500 mb-4 bg-blue-50/20 rounded-r-lg">
                                                                        {children}
                                                                    </blockquote>
                                                                ),
                                                                a: ({ children, href }) => (
                                                                    <a 
                                                                        href={href} 
                                                                        target="_blank" 
                                                                        rel="noopener noreferrer"
                                                                        className="text-google-blue hover:underline inline-flex items-center gap-0.5"
                                                                    >
                                                                        {children}
                                                                        <ExternalLink className="w-3 h-3" />
                                                                    </a>
                                                                )
                                                            }}
                                                        >
                                                            {msg.parts[0].text}
                                                        </ReactMarkdown>
                                                    ) : (msg.role === 'model' && (
                                                        <span className="flex gap-1 items-center py-1">
                                                            <span className="w-1.5 h-1.5 bg-google-blue rounded-full animate-bounce [animation-delay:-0.3s]" />
                                                            <span className="w-1.5 h-1.5 bg-google-blue rounded-full animate-bounce [animation-delay:-0.15s]" />
                                                            <span className="w-1.5 h-1.5 bg-google-blue rounded-full animate-bounce" />
                                                        </span>
                                                    ))}
                                                </div>

                                                {msg.role === 'model' && msg.parts[0].text && !msg.parts[0].text.includes("هذه المعلومات غير متوفرة في مكتبتي") && !msg.parts[0].text.includes("this information is not available in my library") && (
                                                    <div className="mt-4 pt-1 flex justify-start">
                                                        <button
                                                            onClick={() => handlePlayAudio(i, msg.parts[0].text)}
                                                            disabled={playingAudioIndex !== null && playingAudioIndex !== i && isAudioLoading}
                                                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-500 bg-white/50 border border-slate-200 hover:text-google-blue hover:border-google-blue/30 transition-all shadow-sm group disabled:opacity-50"
                                                        >
                                                            {playingAudioIndex === i ? (
                                                                <>
                                                                    {isAudioLoading ? (
                                                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-google-blue" />
                                                                    ) : (
                                                                        <Square className="w-3.5 h-3.5 text-google-red fill-google-red group-hover:scale-110 transition-transform" />
                                                                    )}
                                                                    <span className={isAudioLoading ? "text-google-blue" : "text-google-red"}>
                                                                        {isAudioLoading ? 'Loading Audio...' : 'Stop Playing'}
                                                                    </span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Play className="w-3.5 h-3.5 fill-slate-400 group-hover:fill-google-blue transition-colors" />
                                                                    <span>Listen to Response</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>
                                                )}

                                                {msg.groundingChunks && msg.groundingChunks.length > 0 && (
                                                    <div className="mt-6 pt-4 border-t border-slate-100 space-y-4">
                                                        <div className="flex items-center gap-2 text-[10px] font-bold text-google-blue uppercase tracking-widest">
                                                            <div className="w-1.5 h-1.5 rounded-full bg-google-blue animate-pulse" />
                                                            Neural Grounding Sources
                                                        </div>
                                                        <div className="grid grid-cols-1 gap-3">
                                                            {msg.groundingChunks.map((chunk, idx) => chunk.retrievedContext && chunk.retrievedContext.text && (
                                                                <div key={idx} className="group text-[12px] text-slate-600 bg-slate-50/80 p-4 rounded-2xl border border-slate-100 hover:border-google-blue/30 hover:bg-white hover:google-shadow-sm transition-all leading-relaxed relative overflow-hidden">
                                                                    <div className="absolute top-0 left-0 w-1 h-full bg-google-blue/10 group-hover:bg-google-blue/40 transition-colors" />
                                                                    {chunk.retrievedContext.title && (
                                                                        <div className="text-[10px] font-black text-google-blue mb-2 flex items-center justify-between">
                                                                            <div className="flex items-center gap-1.5">
                                                                                <FileText className="w-3 h-3" />
                                                                                <span className="truncate max-w-[200px]">{chunk.retrievedContext.title}</span>
                                                                            </div>
                                                                            {chunk.retrievedContext.pageNumber && (
                                                                                <span className="bg-blue-100/50 text-google-blue px-2 py-0.5 rounded-full text-[9px]">
                                                                                    SOURCE P.{chunk.retrievedContext.pageNumber}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                    <div className="opacity-80 group-hover:opacity-100 transition-opacity">
                                                                        {chunk.retrievedContext.text}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </motion.div>
                                ))}
                                {isLoading && history[history.length - 1]?.role !== 'model' && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        className="flex justify-start"
                                    >
                                        <div className="flex gap-4">
                                            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#1a73e8] to-[#4285f4] flex items-center justify-center text-white mt-1 shadow-sm">
                                                <Bot className="w-4 h-4" />
                                            </div>
                                            <div className="bg-white border border-slate-100 p-5 rounded-2xl rounded-tl-none google-shadow-sm">
                                                <Spinner />
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        )}
                        <div className="h-4" />
                    </div>
                </div>

                <div className="p-4 md:p-8 pt-0 sticky bottom-0 z-10 w-full object-bottom">
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-50 via-slate-50/90 to-transparent pointer-events-none" />
                    <div className="max-w-4xl mx-auto relative px-4 z-10">
                        <div className="relative flex items-end gap-3 glass border border-white/60 rounded-[2rem] p-2 pr-4 focus-within:bg-white focus-within:ring-4 focus-within:ring-google-blue/10 transition-all google-shadow-lg">
                                <textarea 
                                    rows={1}
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSend();
                                        }
                                    }}
                                    placeholder={isUploading ? "System processing..." : `Ask about ${documents.length} indexed items...`}
                                    disabled={isUploading || isLoading}
                                    className="flex-1 bg-transparent border-none py-4 px-6 focus:outline-none resize-none max-h-48 text-base text-slate-700 font-medium disabled:opacity-50"
                                />
                                <button 
                                    onClick={handleSend}
                                    disabled={!input.trim() || isLoading || isUploading}
                                    className="mb-2 p-3.5 bg-gradient-to-tr from-[#1a73e8] to-[#4285f4] text-white rounded-2xl disabled:from-slate-300 disabled:to-slate-300 disabled:opacity-50 transition-all hover:shadow-lg hover:shadow-blue-500/20 active:scale-95 group relative overflow-hidden"
                                >
                                <div className="absolute inset-0 bg-white/10 translate-y-full group-hover:translate-y-0 transition-transform duration-300" />
                                <Send className="w-5 h-5 relative z-10" />
                            </button>
                        </div>
                        <p className="text-center text-[10px] text-slate-400 mt-4 leading-none select-none">
                            Powered by Gemini 3 Flash + <a href="https://ai.google.dev/gemini-api/docs/file-search" target="_blank" rel="noopener noreferrer" className="text-google-blue hover:underline">File Search tool</a>
                        </p>
                    </div>
                </div>

                {/* Info Popup Overlay */}
                <AnimatePresence>
                    {showInfo && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 z-[60] flex items-center justify-center p-6"
                        >
                            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-md" onClick={() => setShowInfo(false)} />
                            <motion.div 
                                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                                className="relative bg-white google-shadow-2xl rounded-[2.5rem] p-8 md:p-10 max-w-2xl w-full border border-white/20 overflow-hidden"
                            >
                                {/* Header */}
                                <div className="flex items-center justify-between mb-8">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-google-blue/10 rounded-2xl flex items-center justify-center text-google-blue">
                                            <Sparkles className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h3 className="text-xl font-black text-slate-900 tracking-tight leading-none uppercase">Neural Workspace</h3>
                                            <p className="text-[10px] font-bold text-slate-400 tracking-widest mt-1">POWERED BY GEMINI 3 FLASH</p>
                                        </div>
                                    </div>
                                    <button 
                                        onClick={() => setShowInfo(false)}
                                        className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-400"
                                    >
                                        <X className="w-6 h-6" />
                                    </button>
                                </div>

                                <div className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {[
                                            { icon: Upload, step: "01", title: "Knowledge Ingestion", desc: "Instantly process multi-page Research PDFs or complex technical diagrams into a unified neural context." },
                                            { icon: Bot, step: "02", title: "Neural Indexing", desc: "Your files are indexed with multimodal embeddings, enabling Gemini to 'see' and 'read' the data simultaneously." },
                                            { icon: Search, step: "03", title: "Cross-Doc Querying", desc: "Ask questions that require synthesizing information across multiple separate documents or images." },
                                            { icon: Check, step: "04", title: "Multimodal Retrieval", desc: "Receive answers that cite specific text and explain visual data with high-precision grounding." }
                                        ].map((item, idx) => (
                                            <div key={idx} className="p-6 bg-slate-50/50 border border-slate-100 rounded-3xl space-y-3 relative group hover:bg-white hover:google-shadow-sm transition-all">
                                                <div className="w-8 h-8 bg-white border border-slate-100 rounded-xl flex items-center justify-center text-google-blue group-hover:bg-google-blue group-hover:text-white transition-all shadow-sm">
                                                    <item.icon className="w-4 h-4" />
                                                </div>
                                                <div className="absolute top-4 right-6 text-[24px] font-black text-slate-200/50 italic leading-none">{item.step}</div>
                                                <div>
                                                    <h4 className="font-bold text-slate-800 text-sm mb-1">{item.title}</h4>
                                                    <p className="text-[11px] text-slate-500 leading-relaxed font-medium">{item.desc}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    
                                    <div className="p-5 bg-gradient-to-br from-[#1a73e8]/5 to-transparent border border-[#1a73e8]/10 rounded-3xl flex items-center gap-4">
                                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shrink-0 shadow-sm border border-slate-100">
                                            <AlertCircle className="w-6 h-6 text-google-blue" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-bold text-slate-800">Direct Reasoning</h4>
                                            <p className="text-xs text-slate-500 leading-relaxed">Unlike traditional RAG, this workspace uses Gemini 3's native multimodal file search for significantly higher retrieval accuracy.</p>
                                        </div>
                                    </div>
                                </div>
                                <button 
                                    onClick={() => setShowInfo(false)}
                                    className="w-full mt-8 py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-slate-800 transition-all google-shadow"
                                >
                                    Got it, thanks!
                                </button>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Upload/Processing/Deletion Overlay */}
                <AnimatePresence>
                    {(isUploading || isLoadingStore) && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 z-50 flex items-center justify-center p-6"
                        >
                            <div className="absolute inset-0 bg-white/40 backdrop-blur-sm" />
                            <motion.div 
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="relative bg-white google-shadow-lg rounded-[2rem] p-8 max-w-sm w-full text-center space-y-6 border border-slate-100"
                            >
                                <div className="w-16 h-16 bg-gradient-to-tr from-google-blue/20 to-google-blue/5 rounded-2xl flex items-center justify-center mx-auto">
                                    <Spinner />
                                </div>
                                <div className="space-y-4">
                                    <div>
                                        <h4 className="font-bold text-slate-800 text-lg">
                                            {isLoadingStore ? "Workspace Sync" : "Knowledge Ingestion"}
                                        </h4>
                                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                            {isLoadingStore 
                                                ? "Synchronizing your neural workspace and updating indexed records..." 
                                                : "Gemini is indexing your files and building neural embeddings."
                                            }
                                        </p>
                                    </div>
                                    
                                    {!isLoadingStore && isUploading && (
                                        <div className="space-y-3 pt-2">
                                            {uploadingList.slice(0, 2).map(([name, status]) => (
                                                <div key={name} className="space-y-1">
                                                    <div className="flex justify-between gap-2 text-[10px] font-bold text-slate-500">
                                                        <span className="truncate max-w-[120px] shrink-0">{name}</span>
                                                        <span className="text-google-blue truncate text-right">
                                                            {status.indeterminate ? status.message : `${Math.round(status.progress)}%`}
                                                        </span>
                                                    </div>
                                                    <ProgressBar progress={status.progress} indeterminate={status.indeterminate} track="bg-slate-100" />
                                                </div>
                                            ))}
                                            {uploadingList.length > 2 && (
                                                <div className="text-[10px] text-slate-400 font-medium">
                                                    + {uploadingList.length - 2} more files processing...
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default ChatScreen;
