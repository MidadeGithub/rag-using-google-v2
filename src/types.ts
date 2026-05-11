/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
export interface FileSearchStore {
    name: string;
    displayName: string;
    createTime?: string;
    updateTime?: string;
}

export interface Document {
    name: string;
    displayName: string;
    mimeType?: string;
}

export interface Operation {
    name: string;
    done: boolean;
    error?: {
        code: number;
        message: string;
    };
    response?: any;
    metadata?: any;
}

export enum AppStatus {
    Initializing,
    Library,     // Folder/Library List
    Chatting,    // Chat with a specific folder
    Error,
}

export interface ChatMessage {
    role: 'user' | 'model';
    parts: { text: string }[];
    groundingChunks?: any[];
}

export interface SampleFile {
    name: string;
    url: string;
    type: 'paper' | 'diagram';
}
