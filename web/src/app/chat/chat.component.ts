import { AfterViewChecked, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RagService } from '../services/rag.service';

type ChatMessage = { role: 'user' | 'assistant'; content: string; isError?: boolean };
type IndexStatus = 'ready' | 'building' | 'error' | 'missing';
type QuickQuestion = { tag: string; text: string };

/**
 * Chat page. Zero-typing UX: curated question cards (empty state) and chips (during conversation)
 * call send() directly; free-text input stays available. RagService contract is unchanged.
 */
@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="app">
      <!-- Top bar -->
      <header class="topbar">
        <button type="button" class="ghost" (click)="goBack()">← Overview</button>
        <div class="doc">
          <span class="doc-icon" aria-hidden="true">📄</span>
          <span class="doc-name">story.pdf</span>
          <span class="doc-sub">Python for Data Engineering</span>
        </div>
        <div class="bar-right">
          <span class="status" [class.ready]="indexStatus === 'ready'" [class.err]="indexStatus === 'error' || indexStatus === 'missing'" role="status" aria-live="polite">
            <ng-container [ngSwitch]="indexStatus">
              <ng-container *ngSwitchCase="'ready'"><span class="dot pulse"></span>Ready</ng-container>
              <ng-container *ngSwitchCase="'building'"><span class="spinner" aria-hidden="true"></span>Indexing Document...</ng-container>
              <ng-container *ngSwitchDefault><span class="dot"></span>{{ indexStatus === 'error' ? 'Backend error' : 'Index missing' }}</ng-container>
            </ng-container>
          </span>
          <button *ngIf="indexStatus === 'error' || indexStatus === 'missing'" type="button" class="ghost" (click)="retryIndex()">Retry</button>
          <button type="button" class="ghost" (click)="clearChat()" [disabled]="!messages.length || isSending">Clear Chat</button>
        </div>
      </header>
      <p *ngIf="indexError" class="error-banner" role="alert">{{ indexError }}</p>

      <!-- Feed -->
      <main class="feed" #feed>
        <!-- Empty state: question grid -->
        <section *ngIf="!messages.length" class="empty">
          <h1>What would you like to know?</h1>
          <p>Tap a question to ask instantly, or type your own below. Answers come only from the document.</p>
          <div class="grid">
            <button
              type="button"
              class="qcard"
              *ngFor="let q of questions"
              (click)="ask(q.text)"
              [disabled]="indexStatus !== 'ready' || isSending"
            >
              <span class="tag">{{ q.tag }}</span>
              <span class="qtext">{{ q.text }}</span>
            </button>
          </div>
        </section>

        <div class="messages" *ngIf="messages.length">
          <div *ngFor="let m of messages; let i = index" class="row" [class.user]="m.role === 'user'">
            <div *ngIf="m.role === 'user'" class="bubble">{{ m.content }}</div>

            <article *ngIf="m.role === 'assistant'" class="answer" [class.error]="m.isError">
              <div class="answer-head">
                <span class="avatar" aria-hidden="true">AI</span>
                <span class="who">Assistant</span>
                <span *ngIf="!m.isError" class="grounded">✓ Grounded in document</span>
              </div>
              <div class="answer-body">{{ m.content }}</div>
              <button *ngIf="!m.isError" type="button" class="copy" (click)="copy(m.content, i)">
                {{ copiedIndex === i ? 'Copied!' : 'Copy Answer' }}
              </button>
            </article>
          </div>

          <div *ngIf="isSending" class="row">
            <div class="answer typing" role="status" aria-live="polite">
              <span class="avatar" aria-hidden="true">AI</span>
              <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="typing-text">Retrieving &amp; generating...</span>
            </div>
          </div>
        </div>
      </main>

      <!-- Composer -->
      <footer class="composer-wrap">
        <div class="chips" *ngIf="messages.length && remainingQuestions.length" role="list" aria-label="Suggested questions">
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
            [(ngModel)]="draft"
            autocomplete="off"
            [disabled]="indexStatus !== 'ready'"
            [placeholder]="indexStatus === 'ready' ? 'Ask anything about the document…' : 'Waiting for the document index…'"
          />
          <button type="submit" class="send" [disabled]="!draft.trim() || isSending || indexStatus !== 'ready'">Send</button>
        </form>
      </footer>
    </div>
  `,
  styles: [
    `
      :host {
        --bg: #0d0a1a; --surface: #17122b; --border: rgba(255, 255, 255, 0.1);
        --rose: #e11d48; --violet: #9333ea; --amber: #f59e0b; --green: #10b981;
        --text: #f8fafc; --muted: #cbd5e1;
        display: block;
      }
      .app {
        height: 100vh; display: flex; flex-direction: column; background: var(--bg); color: var(--text);
        font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      }
      button { font: inherit; }
      button:focus-visible, input:focus-visible { outline: 3px solid var(--amber); outline-offset: 2px; }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

      /* Top bar */
      .topbar {
        display: flex; align-items: center; gap: 16px; padding: 12px 20px; border-bottom: 1px solid var(--border);
        background: rgba(23, 18, 43, 0.85); backdrop-filter: blur(8px);
      }
      .doc { flex: 1; display: flex; align-items: baseline; gap: 10px; min-width: 0; }
      .doc-name { font-weight: 700; }
      .doc-sub { color: var(--muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .bar-right { display: flex; align-items: center; gap: 10px; }
      .ghost {
        background: transparent; color: var(--text); border: 1px solid var(--border); border-radius: 10px;
        padding: 8px 12px; cursor: pointer; font-weight: 600; font-size: 14px;
      }
      .ghost:hover:not(:disabled) { border-color: rgba(255, 255, 255, 0.3); }
      .ghost:disabled { opacity: 0.45; cursor: default; }
      .status {
        display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; padding: 6px 12px;
        border-radius: 999px; color: var(--amber); background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.35);
      }
      .status.ready { color: var(--green); background: rgba(16, 185, 129, 0.12); border-color: rgba(16, 185, 129, 0.4); }
      .status.err { color: #fda4af; background: rgba(225, 29, 72, 0.12); border-color: rgba(225, 29, 72, 0.4); }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
      .pulse { animation: pulse 1.8s infinite; }
      @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.6); } 70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); } 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); } }
      .spinner { width: 12px; height: 12px; border-radius: 50%; border: 2px solid rgba(245, 158, 11, 0.3); border-top-color: var(--amber); animation: spin 0.8s linear infinite; }
      @keyframes spin { to { transform: rotate(360deg); } }
      .error-banner { margin: 0; padding: 10px 20px; background: rgba(225, 29, 72, 0.12); color: #fecdd3; font-size: 14px; border-bottom: 1px solid rgba(225, 29, 72, 0.3); }

      /* Feed */
      .feed { flex: 1; overflow-y: auto; padding: 28px 20px; scroll-behavior: smooth; }
      .empty { max-width: 900px; margin: 4vh auto 0; text-align: center; }
      .empty h1 { font-size: clamp(26px, 3vw, 38px); margin: 0 0 10px; letter-spacing: -0.01em; }
      .empty p { color: var(--muted); margin: 0 0 28px; line-height: 1.6; }
      .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; text-align: left; }
      .qcard {
        display: flex; flex-direction: column; gap: 10px; padding: 18px; border-radius: 16px; cursor: pointer; text-align: left;
        background: var(--surface); border: 1px solid var(--border); color: var(--text);
        transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
      }
      .qcard:hover:not(:disabled) { transform: translateY(-2px); border-color: rgba(225, 29, 72, 0.55); background: #1d1636; }
      .qcard:disabled { opacity: 0.5; cursor: default; }
      .tag {
        align-self: flex-start; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
        color: var(--amber); background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); padding: 3px 8px; border-radius: 6px;
      }
      .qtext { font-size: 16px; line-height: 1.45; font-weight: 600; }

      .messages { max-width: 900px; margin: 0 auto; display: flex; flex-direction: column; gap: 18px; }
      .row { display: flex; }
      .row.user { justify-content: flex-end; }
      .bubble {
        max-width: 75%; padding: 12px 16px; border-radius: 18px 18px 4px 18px; color: #fff; line-height: 1.55;
        background: linear-gradient(135deg, var(--rose), var(--violet)); white-space: pre-wrap; word-wrap: break-word;
      }
      .answer {
        max-width: 85%; background: var(--surface); border: 1px solid var(--border); border-radius: 4px 18px 18px 18px; padding: 14px 18px;
      }
      .answer.error { border-color: rgba(225, 29, 72, 0.45); }
      .answer-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
      .avatar {
        width: 28px; height: 28px; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; flex: none;
        font-size: 11px; font-weight: 800; color: #fff; background: linear-gradient(135deg, var(--rose), var(--violet));
      }
      .who { font-weight: 700; font-size: 14px; }
      .grounded { font-size: 12px; font-weight: 600; color: var(--green); background: rgba(16, 185, 129, 0.1); padding: 2px 8px; border-radius: 999px; }
      .answer-body { line-height: 1.65; color: var(--text); white-space: pre-wrap; word-wrap: break-word; font-size: 15.5px; }
      .copy {
        margin-top: 10px; background: transparent; border: 1px solid var(--border); color: var(--muted);
        border-radius: 8px; padding: 5px 10px; font-size: 12.5px; cursor: pointer;
      }
      .copy:hover { color: var(--text); border-color: rgba(255, 255, 255, 0.3); }
      .typing { display: flex; align-items: center; gap: 12px; }
      .typing-text { color: var(--muted); font-size: 14px; }
      .dots { display: inline-flex; gap: 4px; }
      .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); animation: blink 1.2s infinite ease-in-out; }
      .dots i:nth-child(2) { animation-delay: 0.15s; } .dots i:nth-child(3) { animation-delay: 0.3s; }
      @keyframes blink { 0%, 80%, 100% { opacity: 0.25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-3px); } }

      /* Composer */
      .composer-wrap { border-top: 1px solid var(--border); background: rgba(23, 18, 43, 0.85); padding: 12px 20px 18px; }
      .chips { max-width: 900px; margin: 0 auto 10px; display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
      .chip {
        flex: none; white-space: nowrap; padding: 8px 14px; border-radius: 999px; cursor: pointer; font-size: 13.5px;
        color: var(--text); background: var(--bg); border: 1px solid rgba(245, 158, 11, 0.35);
      }
      .chip:hover:not(:disabled) { background: rgba(245, 158, 11, 0.1); }
      .chip:disabled { opacity: 0.5; cursor: default; }
      .composer { max-width: 900px; margin: 0 auto; display: flex; gap: 10px; }
      .composer input {
        flex: 1; padding: 13px 16px; border-radius: 12px; font-size: 15.5px; color: var(--text);
        background: var(--bg); border: 1px solid var(--border);
      }
      .composer input::placeholder { color: #94a3b8; }
      .composer input:disabled { opacity: 0.6; }
      .send {
        border: 0; border-radius: 12px; padding: 0 22px; font-weight: 700; color: #fff; cursor: pointer;
        background: linear-gradient(135deg, var(--rose), var(--violet));
      }
      .send:disabled { opacity: 0.45; cursor: default; }

      @media (max-width: 640px) {
        .topbar { flex-wrap: wrap; gap: 10px; padding: 10px 14px; }
        .doc { order: 3; flex-basis: 100%; }
        .bubble, .answer { max-width: 92%; }
        .feed { padding: 18px 14px; }
      }
      @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }
    `,
  ],
})
export class ChatComponent implements OnInit, AfterViewChecked {
  @ViewChild('feed') private feed?: ElementRef<HTMLElement>;

  messages: ChatMessage[] = [];
  draft = '';
  indexStatus: IndexStatus = 'building';
  indexError: string | null = null;
  isSending = false;
  copiedIndex: number | null = null;

  /** Curated for the loaded document (Python for Data Engineering). Last one tests grounding. */
  readonly questions: QuickQuestion[] = [
    { tag: 'Overview', text: 'What are the six areas of the roadmap?' },
    { tag: 'Tools', text: 'Which tools are recommended for ETL and orchestration?' },
    { tag: 'Databases', text: 'Which Python libraries can I use to connect to databases?' },
    { tag: 'Getting started', text: "I'm a complete beginner. Where should I start learning Python?" },
    { tag: 'Big data', text: 'What resources does it suggest for learning PySpark?' },
    { tag: 'Grounding test', text: 'What does the roadmap recommend for Apache Kafka?' },
  ];

  private asked = new Set<string>();
  private shouldScroll = false;

  constructor(private rag: RagService, private router: Router) {}

  get remainingQuestions(): QuickQuestion[] {
    return this.questions.filter((q) => !this.asked.has(q.text));
  }

  ngOnInit() {
    this.bootstrapIndex();
  }

  ngAfterViewChecked() {
    if (this.shouldScroll && this.feed) {
      this.feed.nativeElement.scrollTop = this.feed.nativeElement.scrollHeight;
      this.shouldScroll = false;
    }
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

  async retryIndex() {
    if (this.indexStatus === 'building') return;
    await this.bootstrapIndex();
  }

  goBack() {
    this.router.navigate(['/']);
  }

  clearChat() {
    if (this.isSending) return;
    this.messages = [];
    this.asked.clear();
    this.copiedIndex = null;
  }

  /** One-click question: fill the draft and send immediately. */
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
  }

  async send() {
    if (!this.draft.trim() || this.isSending) return;
    if (this.indexStatus !== 'ready') return;

    const message = this.draft.trim();
    this.draft = '';
    this.asked.add(message);

    this.push({ role: 'user', content: message });
    this.isSending = true;
    this.shouldScroll = true;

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
