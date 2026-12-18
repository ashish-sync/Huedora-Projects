export type ZenRole = 'user' | 'assistant';

export type VoiceState = 'idle' | 'listening' | 'processing' | 'error';

export type AudioPlaybackState = 'idle' | 'playing' | 'paused' | 'error';

export interface ZenContext {
  module: string;
  pageId: string;
}

export interface ZenHistoryItem {
  role: ZenRole;
  text: string;
}

export interface ZenSendOptions {
  signal?: AbortSignal;
  onChunk?: (partialText: string) => void;
  /** Earlier completed turns, oldest first (adapters trim to what they send). */
  history?: ZenHistoryItem[];
}

export type ZenAiMode = 'unknown' | 'live' | 'preview';

export interface ZenResponse {
  id: string;
  text: string;
  createdAt: string;
  suggestions?: string[];
}

export interface ZenMessage {
  id: string;
  role: ZenRole;
  text: string;
  createdAt: string;
  streaming?: boolean;
  error?: boolean;
  suggestions?: string[];
}

export interface ZenServiceAdapter {
  sendMessage(
    message: string,
    context: ZenContext,
    options?: ZenSendOptions
  ): Promise<ZenResponse>;
  /** Optional: whether live AI answers are available. */
  getStatus?(options?: { signal?: AbortSignal }): Promise<{ mode: ZenAiMode; voiceInput?: boolean }>;
  /** Optional: last known mode after a send. */
  readonly mode?: ZenAiMode;
}

export interface ZenShortcutConfig {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}
