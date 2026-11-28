import { Injectable } from '@angular/core';
import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import { firebaseConfig } from '../firebaseConfig';

type EnsureRagIndexResponse =
  | { status: 'ready'; pdfSha256: string; chunkCount?: number }
  | { status: 'building'; message?: string }
  | { status: 'error'; message?: string };

type ChatWithRagResponse =
  | { status: 'ok'; answer: string; sources?: Array<{ chunkIndex: number }> }
  | {
      status: 'ready' | 'building' | 'error' | 'missing';
      message?: string;
      pdfSha256?: string | null;
      chunkCount?: number;
      error?: string | null;
    };

@Injectable({ providedIn: 'root' })
/**
 * Two backends, one interface:
 *  - Local dev (localhost): Firebase callable functions on the Emulator Suite.
 *  - Deployed: same-origin REST endpoints (/api/index-status, /api/chat) served by serverless functions.
 * Response shapes are identical, so the components don't care which one is live.
 */
@Injectable({ providedIn: 'root' })
export class RagService {
  private readonly useEmulator: boolean;
  private ensureRagIndexFn?: ReturnType<typeof httpsCallable>;
  private chatWithRagFn?: ReturnType<typeof httpsCallable>;

  constructor() {
    const host = typeof window !== 'undefined' && window.location ? window.location.hostname : '';
    this.useEmulator = host === 'localhost' || host === '127.0.0.1' || host === '::1';

    if (this.useEmulator) {
      const app = (getApps().length ? getApps()[0] : initializeApp(firebaseConfig)) as FirebaseApp;
      const functions = getFunctions(app);
      connectFunctionsEmulator(functions, '127.0.0.1', 5001);
      this.ensureRagIndexFn = httpsCallable(functions, 'ensureRagIndex');
      this.chatWithRagFn = httpsCallable(functions, 'chatWithRag');
    }
  }

  async ensureIndex(): Promise<EnsureRagIndexResponse> {
    if (this.ensureRagIndexFn) return (await this.ensureRagIndexFn({})).data as EnsureRagIndexResponse;
    return this.postJson<EnsureRagIndexResponse>('/api/index-status', {});
  }

  async chat(message: string, topK = 6): Promise<ChatWithRagResponse> {
    if (this.chatWithRagFn) return (await this.chatWithRagFn({ message, topK })).data as ChatWithRagResponse;
    return this.postJson<ChatWithRagResponse>('/api/chat', { message, topK });
  }

  private async postJson<T>(url: string, body: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({ status: 'error', message: 'HTTP ' + res.status }));
    return data as T;
  }
}
