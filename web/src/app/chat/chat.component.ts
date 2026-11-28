import { AfterViewChecked, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { RagService } from '../services/rag.service';
import { CHAT_STORAGE_KEY, DOCUMENT_LABEL, SAMPLE_QUESTIONS, SampleQuestion } from '../questions';

type ChatMessage = { role: 'user' | 'assistant'; content: string; isError?: boolean };
type IndexStatus = 'ready' | 'building' | 'error' | 'missing';

/**
 * Chat page, editorial plum/tangerine theme.
 * Zero-typing UX: question cards (empty state) and a pill strip (during conversation) call send() directly.
 * Deep link: /chat?q=<questionId> auto-asks that question once the index is ready.
 * The transcript is kept in sessionStorage so leaving and returning doesn't lose it.
 */
@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="app">
      <!-- Floating pill header -->
      <header class="nav-wrap">
        <nav class="nav" aria-label="Chat controls">
          <button type="button" class="link" (click)="goHome()">← HOME</button>
          <span class="status" [ngClass]="indexStatus" role="status" aria-live="polite">
            <ng-container [ngSwitch]="indexStatus">
              <ng-container *ngSwitchCase="'ready'"><span class="dot" aria-hidden="true">●</span> READY</ng-container>
              <ng-container *ngSwitchCase="'building'"><span class="spin" aria-hidden="true">◌</span> INDEXING AGENDA...</ng-container>
              <ng-container *ngSwitchDefault><span aria-hidden="true">●</span> {{ indexStatus === 'error' ? 'ERROR' : 'MISSING' }}</ng-container>
            </ng-container>
          </span>
          <button *ngIf="indexStatus === 'error' || indexStatus === 'missing'" type="button" class="pill ghost" (click)="retryIndex()">RETRY</button>
          <button type="button" class="pill ghost" (click)="clearChat()" [disabled]="!messages.length || isSending">CLEAR</button>
        </nav>
      </header>
      <p *ngIf="indexError" class="error-banner" role="alert">{{ indexError }}</p>

      <!-- Feed -->
      <main class="feed" #feed>
        <section *ngIf="!messages.length" class="empty">
          <span class="label">{{ documentLabel }}</span>
          <h1>Select a question to query the document</h1>
          <div class="grid">
            <button
              type="button"
              class="qcard"
              *ngFor="let q of sampleQuestions"
              (click)="ask(q.text)"
              [disabled]="indexStatus !== 'ready' || isSending"
            >
              <span class="label">{{ q.category }}</span>
              <span class="qtext">{{ q.text }}</span>
              <span class="arrow" aria-hidden="true">→</span>
            </button>
          </div>
          <p class="hint">Or type your own question below.</p>
        </section>

        <div *ngIf="messages.length" class="messages">
          <div *ngFor="let m of messages; let i = index" class="row" [class.user]="m.role === 'user'">
            <div *ngIf="m.role === 'user'" class="bubble">{{ m.content }}</div>
            <article *ngIf="m.role === 'assistant'" class="answer" [class.error]="m.isError">
              <div class="answer-head">
                <span class="label">{{ m.isError ? 'NOTICE' : 'VERIFIED AGENDA ANSWER' }}</span>
                <button *ngIf="!m.isError" type="button" class="copy" (click)="copy(m.content, i)">
                  {{ copiedIndex === i ? 'COPIED ✓' : 'COPY' }}
                </button>
              </div>
              <p *ngFor="let para of paragraphs(m.content)" class="para">{{ para }}</p>
            </article>
          </div>

          <div *ngIf="isSending" class="row">
            <div class="loading" role="status" aria-live="polite"><span class="pulse" aria-hidden="true"></span>Retrieving verified summit sessions...</div>
          </div>
        </div>
      </main>

      <!-- Composer -->
      <footer class="composer-wrap">
        <div *ngIf="messages.length && remainingQuestions.length" class="strip" role="list" aria-label="More questions">
          <button
            type="button"
            role="listitem"
            class="chip"
            *ngFor="let q of remainingQuestions"
            (click)="ask(q.text)"
            [disabled]="indexStatus !== 'ready' || isSending"
          >
            {{ q.text }}
          </button>
        </div>
        <form class="composer" (ngSubmit)="send()">
          <label for="msg" class="sr-only">Your question</label>
          <input
            id="msg"
            name="msg"
            autocomplete="off"
            [(ngModel)]="draft"
            [disabled]="indexStatus !== 'ready'"
            [placeholder]="indexStatus === 'ready' ? 'Ask anything about the summit sessions…' : 'Indexing the agenda…'"
          />
          <button type="submit" class="ask" [disabled]="!draft.trim() || isSending || indexStatus !== 'ready'">ASK →</button>
        </form>
      </footer>
    </div>
  `,
  styles: [
    `
      :host {
        --plum: #35234e; --plum-card: #28193d; --plum-deep: #241538; --orange: #ff8a00; --cream: #fde68a; --text: #fffbeb;
        --green: #34d399; --gold: #fbbf24; --line: rgba(255, 138, 0, 0.3);
        --serif: 'Playfair Display', 'Fraunces', Georgia, serif;
        --mono: 'Space Mono', 'Inter', ui-monospace, monospace;
        display: block;
      }
      .app { height: 100vh; display: flex; flex-direction: column; background: var(--plum); color: var(--text); font-family: var(--mono); }
      button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
      button:disabled { cursor: default; }
      button:focus-visible, input:focus-visible { outline: 2px solid var(--cream); outline-offset: 3px; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      .label { font-size: 11px; letter-spacing: 0.12em; font-weight: 700; color: var(--orange); }

      /* Header */
      .nav-wrap { display: flex; justify-content: center; padding: 16px 14px 8px; }
      .nav {
        display: flex; align-items: center; gap: 14px; padding: 6px 8px 6px 18px; border-radius: 999px;
        border: 1px solid var(--line); background: rgba(255, 255, 255, 0.04); max-width: 100%; flex-wrap: wrap; justify-content: center;
      }
      .link { color: var(--orange); font-size: 12px; letter-spacing: 0.12em; font-weight: 700; }
      .status { font-size: 12px; letter-spacing: 0.12em; font-weight: 700; color: var(--gold); display: inline-flex; gap: 6px; align-items: center; }
      .status.ready { color: var(--green); }
      .status.error, .status.missing { color: #fb7185; }
      .dot { animation: glow 1.8s infinite; }
      @keyframes glow { 50% { opacity: 0.35; } }
      .spin { display: inline-block; animation: spin 1s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }
      .pill { font-size: 12px; letter-spacing: 0.12em; font-weight: 700; padding: 8px 14px; border-radius: 999px; }
      .pill.ghost { color: var(--orange); border: 1px solid var(--line); }
      .pill.ghost:disabled { opacity: 0.4; }
      .error-banner { margin: 0 auto; max-width: 860px; padding: 8px 16px; color: #fecdd3; font-size: 13px; text-align: center; }

      /* Feed */
      .feed { flex: 1; overflow-y: auto; padding: 16px 16px 24px; scroll-behavior: smooth; }
      .empty { max-width: 860px; margin: 3vh auto 0; text-align: center; }
      .empty h1 { font-family: var(--serif); font-weight: 400; color: var(--text); font-size: clamp(28px, 4vw, 44px); line-height: 1.12; margin: 12px 0 28px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; text-align: left; }
      .qcard {
        position: relative; display: flex; flex-direction: column; gap: 10px; padding: 18px 44px 18px 18px; text-align: left;
        background: var(--plum-card); border: 1px solid rgba(255, 138, 0, 0.3); border-radius: 14px;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .qcard:hover:not(:disabled) { transform: translateY(-3px); border-color: var(--orange); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25); }
      .qcard:disabled { opacity: 0.5; }
      .qtext { font-family: var(--serif); font-size: 19px; line-height: 1.35; color: var(--text); }
      .arrow { position: absolute; right: 16px; bottom: 16px; color: var(--orange); font-size: 18px; transition: transform 0.15s ease; }
      .qcard:hover:not(:disabled) .arrow { transform: translateX(4px); }
      .hint { color: rgba(255, 251, 235, 0.6); font-size: 12px; letter-spacing: 0.05em; margin-top: 22px; }

      .messages { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
      .row { display: flex; }
      .row.user { justify-content: flex-end; }
      .bubble {
        max-width: 78%; background: var(--orange); color: #241538; font-weight: 600; font-size: 14.5px; line-height: 1.5;
        padding: 12px 16px; border-radius: 18px 18px 4px 18px; white-space: pre-wrap; word-wrap: break-word;
      }
      .answer {
        max-width: 88%; background: var(--plum-deep); border: 1px solid var(--line); color: var(--text);
        border-radius: 4px 18px 18px 18px; padding: 14px 18px;
      }
      .answer.error { border-color: rgba(251, 113, 133, 0.5); }
      .answer-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
      .copy { font-size: 11px; letter-spacing: 0.12em; font-weight: 700; color: var(--cream); padding: 4px 10px; border: 1px solid var(--line); border-radius: 999px; }
      .copy:hover { border-color: var(--orange); }
      .para { margin: 0 0 10px; line-height: 1.65; font-size: 14.5px; white-space: pre-wrap; word-wrap: break-word; font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; }
      .para:last-child { margin-bottom: 0; }
      .loading { display: inline-flex; align-items: center; gap: 10px; color: var(--orange); font-size: 13px; letter-spacing: 0.05em; }
      .pulse { width: 10px; height: 10px; border-radius: 50%; background: var(--orange); animation: ping 1.2s infinite; }
      @keyframes ping { 0% { box-shadow: 0 0 0 0 rgba(255, 138, 0, 0.6); } 80%, 100% { box-shadow: 0 0 0 10px rgba(255, 138, 0, 0); } }

      /* Composer */
      .composer-wrap { padding: 8px 16px 18px; }
      .strip { max-width: 860px; margin: 0 auto 10px; display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
      .chip {
        flex: none; white-space: nowrap; font-size: 12.5px; padding: 8px 14px; border-radius: 999px;
        border: 1px solid var(--line); color: var(--text); background: rgba(255, 255, 255, 0.04); transition: border-color 0.15s ease;
      }
      .chip:hover:not(:disabled) { border-color: var(--orange); color: var(--orange); }
      .chip:disabled { opacity: 0.45; }
      .composer {
        max-width: 860px; margin: 0 auto; display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 20px;
        border: 1px solid rgba(255, 138, 0, 0.35); border-radius: 999px; background: rgba(255, 255, 255, 0.04);
      }
      .composer input { flex: 1; min-width: 0; background: transparent; border: 0; color: var(--text); font: 14.5px var(--mono); padding: 10px 0; }
      .composer input:focus-visible { outline: none; }
      .composer:focus-within { border-color: var(--orange); }
      .composer input::placeholder { color: rgba(255, 251, 235, 0.5); }
      .ask {
        background: var(--orange); color: var(--plum); font-weight: 700; font-size: 12px; letter-spacing: 0.12em;
        padding: 12px 20px; border-radius: 999px; transition: background 0.15s ease;
      }
      .ask:hover:not(:disabled) { background: #ffa033; }
      .ask:disabled { opacity: 0.4; }

      @media (max-width: 640px) {
        .grid { grid-template-columns: 1fr; }
        .bubble, .answer { max-width: 94%; }
      }
      @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
    `,
  ],
})
export class ChatComponent implements OnInit, AfterViewChecked {
  @ViewChild('feed') private feed?: ElementRef<HTMLElement>;

  readonly sampleQuestions: SampleQuestion[] = SAMPLE_QUESTIONS;
  readonly documentLabel = DOCUMENT_LABEL;
  messages: ChatMessage[] = [];
  draft = '';
  indexStatus: IndexStatus = 'building';
  indexError: string | null = null;
  isSending = false;
  copiedIndex: number | null = null;

  private pendingQuestion: string | null = null;
  private shouldScroll = false;

  constructor(private rag: RagService, private router: Router, private route: ActivatedRoute) {}

  get remainingQuestions(): SampleQuestion[] {
    const asked = new Set(this.messages.filter((m) => m.role === 'user').map((m) => m.content));
    return this.sampleQuestions.filter((q) => !asked.has(q.text));
  }

  ngOnInit() {
    this.restore();
    const id = this.route.snapshot.queryParamMap.get('q');
    this.pendingQuestion = this.sampleQuestions.find((q) => q.id === id)?.text ?? null;
    if (id) this.router.navigate([], { queryParams: {}, replaceUrl: true }); // consume the deep link
    this.bootstrapIndex();
  }

  ngAfterViewChecked() {
    if (this.shouldScroll && this.feed) {
      this.feed.nativeElement.scrollTop = this.feed.nativeElement.scrollHeight;
      this.shouldScroll = false;
    }
  }

  /** Split into paragraphs and strip light markdown (**bold**, *italic*, "* " bullets) for clean plain-text display. */
  paragraphs(text: string): string[] {
    const clean = text
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/^(\s*)[*-]\s+/gm, '$1• ')
      .replace(/(^|[\s(])\*(?!\s)([^*\n]+?)\*(?=[\s).,:;!?]|$)/gm, '$1$2');
    const parts = clean.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    return parts.length ? parts : [clean];
  }

  private sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  private async bootstrapIndex() {
    this.indexError = null;
    this.indexStatus = 'building';

    for (let attempt = 0; attempt < 45; attempt++) {
      try {
        const res = await this.rag.ensureIndex();
        if (res.status === 'ready') {
          this.indexStatus = 'ready';
          this.flushPending();
          return;
        }
        if (res.status === 'building') {
          await this.sleep(2000);
          continue;
        }
        if (res.status === 'error') {
          this.indexStatus = 'error';
          this.indexError = res.message ?? 'Failed building index';
          return;
        }
      } catch (e: any) {
        this.indexStatus = 'error';
        this.indexError = e?.message ?? String(e);
        return;
      }
    }
    this.indexStatus = 'missing';
  }

  private flushPending() {
    if (!this.pendingQuestion) return;
    const q = this.pendingQuestion;
    this.pendingQuestion = null;
    this.ask(q);
  }

  async retryIndex() {
    if (this.indexStatus === 'building') return;
    await this.bootstrapIndex();
  }

  goHome() {
    this.router.navigate(['/']);
  }

  clearChat() {
    if (this.isSending) return;
    this.messages = [];
    this.copiedIndex = null;
    this.persist();
  }

  /** One click: fill the draft and send immediately. */
  ask(text: string) {
    if (this.isSending || this.indexStatus !== 'ready') return;
    this.draft = text;
    this.send();
  }

  async copy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      this.copiedIndex = index;
      setTimeout(() => {
        if (this.copiedIndex === index) this.copiedIndex = null;
      }, 1800);
    } catch {
      this.copiedIndex = null;
    }
  }

  private push(msg: ChatMessage) {
    this.messages.push(msg);
    this.shouldScroll = true;
    this.persist();
  }

  private persist() {
    try {
      sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(this.messages));
    } catch {
      /* storage unavailable: transcript just won't survive navigation */
    }
  }

  private restore() {
    try {
      const raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        this.messages = parsed.filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m?.content === 'string');
        this.shouldScroll = true;
      }
    } catch {
      this.messages = [];
    }
  }

  async send() {
    if (!this.draft.trim() || this.isSending) return;
    if (this.indexStatus !== 'ready') return;

    const message = this.draft.trim();
    this.draft = '';
    this.push({ role: 'user', content: message });
    this.isSending = true;

    try {
      const res = await this.rag.chat(message, 6);
      if (res.status === 'ok') {
        this.push({ role: 'assistant', content: res.answer });
      } else if (res.status === 'building') {
        this.push({ role: 'assistant', content: 'The index is still building. Please try again in a moment.', isError: true });
        await this.bootstrapIndex();
      } else {
        this.push({ role: 'assistant', content: res.message ?? `Request failed (status: ${res.status}).`, isError: true });
      }
    } catch (e: any) {
      this.push({ role: 'assistant', content: `Error: ${e?.message ?? String(e)}`, isError: true });
    } finally {
      this.isSending = false;
      this.shouldScroll = true;
    }
  }
}
