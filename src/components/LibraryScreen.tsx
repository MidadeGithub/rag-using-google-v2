import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
    Folder, 
    Plus, 
    Trash2, 
    MessageSquare, 
    ChevronRight,
    Search,
    BookOpen,
    Clock,
    Sparkles,
    AlertCircle
} from 'lucide-react';
import { FileSearchStore } from '../types';
import Button from './Button';
import Spinner from './Spinner';

interface LibraryScreenProps {
    stores: FileSearchStore[];
    onSelectStore: (store: FileSearchStore) => void;
    onCreateStore: (displayName: string) => void;
    onDeleteStore: (storeName: string) => void;
    isLoading: boolean;
}

const LibraryScreen: React.FC<LibraryScreenProps> = ({ 
    stores, 
    onSelectStore, 
    onCreateStore, 
    onDeleteStore,
    isLoading 
}) => {
    const [newStoreName, setNewStoreName] = useState('');
    const [showCreate, setShowCreate] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredStores = stores.filter(s => 
        s.displayName.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleCreate = (e: React.FormEvent) => {
        e.preventDefault();
        if (newStoreName.trim()) {
            onCreateStore(newStoreName.trim());
            setNewStoreName('');
            setShowCreate(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50/50 p-6 md:p-12 font-sans relative overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-google-blue/5 blur-[120px] rounded-full -mr-64 -mt-64" />
            <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-google-yellow/5 blur-[120px] rounded-full -ml-64 -mb-64" />

            <div className="max-w-5xl mx-auto relative z-10">
                <header className="mb-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="w-10 h-10 bg-gradient-to-tr from-google-blue to-google-blue/70 rounded-xl flex items-center justify-center text-white shadow-lg shadow-google-blue/20">
                                <BookOpen className="w-6 h-6" />
                            </div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tight leading-none uppercase">Neural Libraries</h1>
                        </div>
                        <p className="text-slate-500 font-medium">Manage your document folders and intelligent collections.</p>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="relative group">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-google-blue transition-colors" />
                            <input 
                                type="text"
                                placeholder="Search folders..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-google-blue/5 focus:border-google-blue transition-all w-full md:w-64 text-sm"
                            />
                        </div>
                        <button 
                            onClick={() => setShowCreate(true)}
                            className="bg-slate-900 text-white px-5 py-2 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-slate-800 transition-all google-shadow active:scale-[0.98]"
                        >
                            <Plus className="w-4 h-4" />
                            New Folder
                        </button>
                    </div>
                </header>

                {showCreate && (
                    <motion.div 
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mb-10 bg-white p-6 rounded-3xl border border-google-blue/10 google-shadow-lg"
                    >
                        <form onSubmit={handleCreate} className="flex flex-col md:flex-row gap-4">
                            <div className="flex-1">
                                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 px-1">Library Name</label>
                                <input 
                                    type="text" 
                                    placeholder="e.g., Marketing Q2, Research Papers, HR Docs..."
                                    value={newStoreName}
                                    onChange={(e) => setNewStoreName(e.target.value)}
                                    autoFocus
                                    className="w-full px-5 py-3 bg-slate-50 border border-slate-100 rounded-2xl focus:outline-none focus:ring-4 focus:ring-google-blue/5 focus:border-google-blue transition-all text-slate-700 font-medium"
                                />
                            </div>
                            <div className="flex items-end gap-3">
                                <Button 
                                    type="button" 
                                    variant="secondary" 
                                    className="h-12 px-6 rounded-2xl"
                                    onClick={() => setShowCreate(false)}
                                >
                                    Cancel
                                </Button>
                                <Button 
                                    type="submit" 
                                    className="h-12 px-8 rounded-2xl"
                                    disabled={!newStoreName.trim() || isLoading}
                                >
                                    {isLoading ? <Spinner className="w-5 h-5 border-white" /> : 'Create Library'}
                                </Button>
                            </div>
                        </form>
                    </motion.div>
                )}

                {stores.length === 0 && !isLoading ? (
                    <div className="py-20 text-center glass rounded-[3rem] border border-white/60 google-shadow-sm">
                        <div className="w-20 h-20 bg-slate-100 rounded-[2rem] flex items-center justify-center mx-auto mb-6 text-slate-300">
                            <Folder className="w-10 h-10" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800 mb-2">No libraries found</h2>
                        <p className="text-slate-500 max-w-sm mx-auto mb-8 leading-relaxed">
                            Start by creating your first folder to organize and chat with your documents.
                        </p>
                        <Button 
                            className="px-8 py-3 rounded-2xl h-auto"
                            onClick={() => setShowCreate(true)}
                        >
                            Create First Folder
                        </Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredStores.map((store, idx) => (
                            <motion.div
                                key={store.name}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: idx * 0.05 }}
                                className="group relative bg-white border border-slate-100 rounded-[2.5rem] p-8 hover:google-shadow-xl transition-all duration-300 hover:border-google-blue/20 flex flex-col h-full"
                            >
                                <div className="flex items-start justify-between mb-8">
                                    <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:bg-google-blue/10 group-hover:text-google-blue transition-colors duration-300">
                                        <Folder className="w-7 h-7" />
                                    </div>
                                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                        <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (confirm('Are you sure you want to delete this folder and all its documents?')) {
                                                    onDeleteStore(store.name);
                                                }
                                            }}
                                            className="p-2 hover:bg-red-50 text-slate-300 hover:text-google-red rounded-xl transition-all"
                                            title="Delete Folder"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>

                                <div className="flex-1">
                                    <h3 className="text-xl font-bold text-slate-800 mb-2 group-hover:text-google-blue transition-colors line-clamp-2">
                                        {store.displayName}
                                    </h3>
                                    <div className="flex flex-wrap items-center gap-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6">
                                        <div className="flex items-center gap-1.5">
                                            <Clock className="w-3 h-3" />
                                            {store.createTime ? new Date(store.createTime).toLocaleDateString() : 'N/A'}
                                        </div>
                                        <div className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-50 rounded group-hover:bg-google-blue/10 group-hover:text-google-blue transition-colors">
                                            <Sparkles className="w-3 h-3" />
                                            AI-Ready
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-slate-50 mt-auto">
                                    <button 
                                        onClick={() => onSelectStore(store)}
                                        className="w-full flex items-center justify-between group/btn"
                                    >
                                        <div className="flex items-center gap-2 text-slate-900 group-hover/btn:text-google-blue transition-colors">
                                            <MessageSquare className="w-4 h-4" />
                                            <span className="text-sm font-black uppercase tracking-tight">Open Chat</span>
                                        </div>
                                        <div className="w-8 h-8 rounded-full border border-slate-100 flex items-center justify-center group-hover/btn:border-google-blue/30 group-hover/btn:bg-google-blue/5 group-hover/btn:translate-x-1 transition-all">
                                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover/btn:text-google-blue" />
                                        </div>
                                    </button>
                                </div>
                            </motion.div>
                        ))}

                        {/* Add Folder Card */}
                        {!showCreate && filteredStores.length > 0 && (
                            <button 
                                onClick={() => setShowCreate(true)}
                                className="border-4 border-dashed border-slate-100 rounded-[2.5rem] p-8 flex flex-col items-center justify-center gap-4 hover:border-google-blue/20 hover:bg-google-blue/5 transition-all text-slate-300 hover:text-google-blue group h-full min-h-[220px]"
                            >
                                <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center border-2 border-slate-100 group-hover:border-google-blue/20 transition-all">
                                    <Plus className="w-8 h-8" />
                                </div>
                                <span className="font-black text-sm uppercase tracking-widest opacity-60">Add New Library</span>
                            </button>
                        )}
                    </div>
                )}

                {isLoading && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/20 backdrop-blur-sm">
                        <div className="bg-white google-shadow-2xl rounded-[2rem] p-8 text-center space-y-4 border border-slate-100">
                            <Spinner />
                            <div>
                                <h4 className="font-bold text-slate-800">Processing Request</h4>
                                <p className="text-xs text-slate-500 mt-1">Please wait while we update your libraries.</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Empty search state */}
            {filteredStores.length === 0 && stores.length > 0 && (
                <div className="text-center py-20 text-slate-400">
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    <p className="font-medium">No libraries match "{searchQuery}"</p>
                </div>
            )}
        </div>
    );
};

export default LibraryScreen;
