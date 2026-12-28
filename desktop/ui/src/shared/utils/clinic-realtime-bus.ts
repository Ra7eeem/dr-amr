'use client';

import type { ChatMessageItem } from '@/features/chat/apis/chat.action';

export type ClinicRealtimeConnectionState = 'connected' | 'connecting' | 'disconnected';

const CHAT_BROADCAST_CHANNEL = 'clinic-chat-sync';
const CHAT_READ_BROADCAST_CHANNEL = 'clinic-chat-read-sync';

export interface ChatReadReceiptEvent {
  messageIds: string[];
  readById: string;
  readByName?: string | null;
  readAt: string;
}

let currentConnectionState: ClinicRealtimeConnectionState = 'connecting';
const statusListeners = new Set<(status: ClinicRealtimeConnectionState) => void>();
const chatListeners = new Set<(message: ChatMessageItem) => void>();
const chatReadListeners = new Set<(receipt: ChatReadReceiptEvent) => void>();

export function getClinicRealtimeConnectionState(): ClinicRealtimeConnectionState {
  return currentConnectionState;
}

export function publishClinicRealtimeState(status: ClinicRealtimeConnectionState) {
  currentConnectionState = status;
  for (const listener of statusListeners) {
    try {
      listener(status);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeClinicRealtimeState(
  listener: (status: ClinicRealtimeConnectionState) => void
): () => void {
  statusListeners.add(listener);
  listener(currentConnectionState);
  return () => {
    statusListeners.delete(listener);
  };
}

/**
 * Publishes a chat message to all in-window subscribers and sibling Electron/browser windows.
 */
export function publishClinicChatMessage(message: ChatMessageItem, broadcast = false) {
  if (!message?.id) return;
  for (const listener of chatListeners) {
    try {
      listener(message);
    } catch {
      // Ignore subscriber errors
    }
  }
  if (broadcast && typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(CHAT_BROADCAST_CHANNEL);
      ch.postMessage(message);
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function subscribeClinicChatMessages(
  listener: (message: ChatMessageItem) => void
): () => void {
  chatListeners.add(listener);

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(CHAT_BROADCAST_CHANNEL);
      ch.onmessage = (event) => {
        const msg = event.data as ChatMessageItem | undefined;
        if (msg?.id) {
          listener(msg);
        }
      };
    } catch {
      ch = null;
    }
  }

  return () => {
    chatListeners.delete(listener);
    try {
      ch?.close();
    } catch {
      // Ignore cleanup errors
    }
  };
}

/**
 * Publishes read receipt events to all subscribers and sibling Electron/browser windows.
 */
export function publishClinicChatRead(receipt: ChatReadReceiptEvent, broadcast = false) {
  if (!receipt?.messageIds?.length) return;
  for (const listener of chatReadListeners) {
    try {
      listener(receipt);
    } catch {
      // Ignore subscriber errors
    }
  }
  if (broadcast && typeof BroadcastChannel !== 'undefined') {
    try {
      const ch = new BroadcastChannel(CHAT_READ_BROADCAST_CHANNEL);
      ch.postMessage(receipt);
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

export function subscribeClinicChatRead(
  listener: (receipt: ChatReadReceiptEvent) => void
): () => void {
  chatReadListeners.add(listener);

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      ch = new BroadcastChannel(CHAT_READ_BROADCAST_CHANNEL);
      ch.onmessage = (event) => {
        const receipt = event.data as ChatReadReceiptEvent | undefined;
        if (Array.isArray(receipt?.messageIds) && receipt.messageIds.length > 0) {
          listener(receipt);
        }
      };
    } catch {
      ch = null;
    }
  }

  return () => {
    chatReadListeners.delete(listener);
    try {
      ch?.close();
    } catch {
      // Ignore cleanup errors
    }
  };
}
