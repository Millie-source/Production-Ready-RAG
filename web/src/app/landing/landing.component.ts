import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { CHAT_STORAGE_KEY, SAMPLE_QUESTIONS } from '../questions';

type Tile = { label: string; value: string; framed: boolean; tone: 'plain' | 'orange' | 'cream' };

type QuickLink = { label: string; action: 'chat' | 'preview' | 'how'; questionId?: string };

/**
 * Landing page: editorial layout.
 * Pill nav (menu + CTA) -> monumental wordmark -> 3x3 collage preview (click to zoom) -> quick links.
 * Quick links deep-link into /chat?q=<questionId>, which auto-asks that question once the index is ready.
 */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="page">
      <!-- Floating pill navigation -->
      <header class="nav-wrap">
        <nav class="nav" aria-label="Primary">
          <span class="emblem" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <button type="button" class="menu-btn" (click)="openMenu()" [attr.aria-expanded]="menuOpen" aria-controls="menu">
            MENU <span aria-hidden="true">•</span>
          </button>
          <button type="button" class="cta-pill" (click)="goChat()">LAUNCH DEMO →</button>
        </nav>
      </header>

      <main class="hero">
        <h1 class="wordmark">TAMBUA <span class="rag">RAG</span></h1>
        <p class="subtitle">Grounded AI for Women in Tech Summit Kenya 2026 — tap a question or ask anything about the sessions.</p>

        <!-- 3x3 collage preview -->
        <button type="button" class="collage" (click)="openPreview()" aria-label="Preview the summit agenda and sample questions">
          <span
            *ngFor="let t of tiles"
            class="tile"
            [class.framed]="t.framed"
            [class.orange]="t.tone === 'orange'"
            [class.cream]="t.tone === 'cream'"
          >
            <small>{{ t.label }}</small>
            <strong>{{ t.value }}</strong>
          </span>
          <span class="zoom" aria-hidden="true">VIEW AGENDA ↗</span>
        </button>

        <!-- Quick links -->
        <nav class="links" aria-label="Quick links">
          <div class="links-row">
            <ng-container *ngFor="let l of linksTop; let last = last">
              <button type="button" class="link" (click)="runLink(l)">{{ l.label }}</button>
              <span *ngIf="!last" class="sep" aria-hidden="true">•</span>
            </ng-container>
          </div>
          <div class="links-row">
            <ng-container *ngFor="let l of linksBottom; let last = last">
              <button type="button" class="link" (click)="runLink(l)">{{ l.label }}</button>
              <span *ngIf="!last" class="sep" aria-hidden="true">•</span>
            </ng-container>
          </div>
        </nav>
      </main>

      <!-- Full-screen menu overlay -->
      <div id="menu" class="menu" [class.open]="menuOpen" role="dialog" aria-modal="true" aria-label="Menu" [attr.aria-hidden]="!menuOpen">
        <div class="nav-wrap">
          <div class="nav">
            <span class="emblem" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="menu-title">TAMBUA</span>
            <button type="button" class="cta-pill ghost" (click)="closeMenu()" [attr.tabindex]="menuOpen ? 0 : -1">CLOSE ×</button>
          </div>
        </div>
        <ol class="menu-items">
          <li><button type="button" (click)="goChat()" [attr.tabindex]="menuOpen ? 0 : -1"><span>01.</span> Interactive Document Chat</button></li>
          <li><button type="button" (click)="openPreview()" [attr.tabindex]="menuOpen ? 0 : -1"><span>02.</span> Agenda Preview</button></li>
          <li><button type="button" (click)="openHow()" [attr.tabindex]="menuOpen ? 0 : -1"><span>03.</span> How RAG Works</button></li>
          <li><button type="button" (click)="resetSession()" [attr.tabindex]="menuOpen ? 0 : -1"><span>04.</span> Reset Session</button></li>
        </ol>
        <p class="menu-foot" role="status" aria-live="polite">{{ resetNote }}</p>
      </div>

      <!-- Lightbox: reference sheet + sample questions -->
      <div *ngIf="previewOpen" class="modal" role="dialog" aria-modal="true" aria-label="Summit agenda and sample questions" (click)="closeModals()">
        <div class="modal-card wide" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <span class="label">SUMMIT REFERENCE SHEET</span>
            <button type="button" class="cta-pill ghost" (click)="closeModals()">CLOSE ×</button>
          </div>
          <div class="sheet">
            <img *ngIf="!imageMissing" [src]="previewSrc" alt="Women in Tech Summit Kenya 2026 agenda: the loaded document" (error)="imageMissing = true" />
            <div class="sheet-qs">
              <span class="label">TAP TO ASK</span>
              <button type="button" class="q" *ngFor="let q of questions" (click)="goChat(q.id)">
                <small>{{ q.category }}</small>{{ q.text }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- How RAG works -->
      <div *ngIf="howOpen" class="modal" role="dialog" aria-modal="true" aria-label="How RAG works" (click)="closeModals()">
        <div class="modal-card" (click)="$event.stopPropagation()">
          <div class="modal-head">
            <span class="label">BEHIND THE SCENES</span>
            <button type="button" class="cta-pill ghost" (click)="closeModals()">CLOSE ×</button>
          </div>
          <h2 class="how-title">How RAG works</h2>
          <ol class="how">
            <li><b>Ingest</b> The agenda PDF is read and fingerprinted (SHA-256), so it's never re-processed if unchanged.</li>
            <li><b>Chunk</b> Text is split into 1,200-character windows with 200 characters of overlap.</li>
            <li><b>Embed</b> Each chunk becomes a vector with gemini-embedding-001.</li>
            <li><b>Retrieve</b> Your question is embedded too; the closest chunks win (cosine similarity).</li>
            <li><b>Generate</b> Gemini answers from those excerpts only, or says "I don't know".</li>
          </ol>
          <button type="button" class="cta-pill" (click)="goChat()">TRY IT →</button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        --plum: #35234e; --plum-deep: #241538; --orange: #ff8a00; --cream: #fde68a; --text: #fffbeb;
        --surface: rgba(255, 255, 255, 0.04); --line: rgba(255, 138, 0, 0.25);
        --serif: 'Playfair Display', 'Fraunces', Georgia, serif;
        --mono: 'Space Mono', 'Inter', ui-monospace, monospace;
        display: block;
      }
      .page { min-height: 100vh; background: var(--plum); color: var(--text); font-family: var(--mono); overflow-x: hidden; }
      button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
      button:focus-visible { outline: 2px solid var(--cream); outline-offset: 3px; border-radius: 6px; }

      /* Pill nav */
      .nav-wrap { display: flex; justify-content: center; padding: 22px 16px 0; }
      .nav {
        display: flex; align-items: center; gap: 18px; padding: 6px 8px 6px 18px; border-radius: 999px;
        border: 1px solid var(--line); background: var(--surface); backdrop-filter: blur(6px);
      }
      .emblem { display: grid; grid-template-columns: 8px 8px; gap: 3px; }
      .emblem i { width: 8px; height: 8px; background: var(--orange); }
      .emblem i:nth-child(2), .emblem i:nth-child(3) { border-radius: 50%; }
      .menu-btn, .menu-title { color: var(--orange); font-size: 12px; letter-spacing: 0.12em; font-weight: 700; }
      .cta-pill {
        background: var(--orange); color: var(--plum); font-weight: 700; font-size: 12px; letter-spacing: 0.12em;
        padding: 10px 18px; border-radius: 999px; transition: transform 0.15s ease, background 0.15s ease;
      }
      .cta-pill:hover { transform: translateY(-1px); background: #ffa033; }
      .cta-pill.ghost { background: transparent; color: var(--orange); border: 1px solid var(--line); }

      /* Hero */
      .hero { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 6vh 20px 48px; }
      .wordmark .rag { font-style: italic; }
      .wordmark {
        font-family: var(--serif); font-weight: 400; color: var(--orange); margin: 0;
        font-size: clamp(3.5rem, 11vw, 7rem); line-height: 0.95; letter-spacing: -0.02em;
      }
      .subtitle { color: rgba(255, 255, 255, 0.8); font-size: 14px; line-height: 1.6; margin: 18px 0 34px; max-width: 520px; }

      /* Collage */
      .collage {
        position: relative; width: 100%; max-width: 340px; aspect-ratio: 1; display: grid;
        grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 1fr); gap: 6px; padding: 0;
      }
      .tile {
        position: relative; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 6px;
        padding: 8px; text-align: center; background: var(--surface); border: 1px solid var(--line);
        border-radius: 4px; transition: transform 0.25s ease;
      }
      .tile small { font-size: 9px; letter-spacing: 0.12em; color: var(--cream); line-height: 1.3; }
      .tile strong { font-family: var(--serif); font-weight: 400; color: var(--orange); font-size: clamp(13px, 3.6vw, 19px); line-height: 1.15; }
      .tile.orange { background: var(--orange); border-color: var(--orange); }
      .tile.orange small, .tile.orange strong { color: var(--plum-deep); }
      .tile.cream { background: var(--text); border-color: var(--text); }
      .tile.cream small { color: #8a4b00; }
      .tile.cream strong { color: var(--plum); }
      .tile.framed { outline: 3px solid #fff; outline-offset: -3px; transform: translate(4px, -4px); }
      .collage:hover .tile.framed { transform: translate(6px, -6px); }
      .collage:hover .tile:not(.framed) { transform: scale(0.98); }
      .zoom {
        position: absolute; right: -6px; bottom: -14px; font-size: 10px; letter-spacing: 0.12em; font-weight: 700;
        color: var(--plum); background: var(--orange); padding: 6px 10px; border-radius: 999px;
      }

      /* Quick links */
      .links { margin-top: 44px; display: flex; flex-direction: column; gap: 10px; }
      .links-row { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px 14px; }
      .link { color: var(--orange); font-size: 13px; letter-spacing: 0.05em; padding: 4px 2px; border-bottom: 1px solid transparent; }
      .link:hover { border-bottom-color: var(--orange); }
      .sep { color: rgba(255, 138, 0, 0.5); font-size: 12px; }

      /* Menu overlay */
      .menu {
        position: fixed; inset: 0; z-index: 40; background: var(--plum-deep); display: flex; flex-direction: column;
        opacity: 0; transform: translateY(-24px); pointer-events: none; visibility: hidden;
        transition: opacity 0.3s ease, transform 0.35s ease, visibility 0s linear 0.35s;
      }
      .menu.open { opacity: 1; transform: none; pointer-events: auto; visibility: visible; transition: opacity 0.3s ease, transform 0.35s ease; }
      .menu-items { list-style: none; margin: auto; padding: 0 24px; display: flex; flex-direction: column; gap: 6px; max-width: 900px; width: 100%; }
      .menu-items button {
        font-family: var(--serif); color: var(--orange); font-size: clamp(1.8rem, 5vw, 3.4rem); line-height: 1.15;
        text-align: left; padding: 8px 0; width: 100%; border-bottom: 1px solid var(--line); transition: padding-left 0.2s ease, color 0.2s ease;
      }
      .menu-items button:hover { padding-left: 14px; color: #ffa033; }
      .menu-items span { font-family: var(--mono); font-size: 0.35em; letter-spacing: 0.12em; vertical-align: middle; margin-right: 14px; color: var(--cream); }
      .menu-foot { text-align: center; color: var(--cream); font-size: 12px; letter-spacing: 0.08em; min-height: 18px; margin: 0 0 30px; }

      /* Modals */
      .modal {
        position: fixed; inset: 0; z-index: 50; background: rgba(20, 11, 33, 0.9); display: flex;
        align-items: center; justify-content: center; padding: 20px;
      }
      .modal-card {
        background: var(--plum-deep); border: 1px solid var(--line); border-radius: 18px; padding: 20px;
        width: 100%; max-width: 620px; max-height: 92vh; overflow: auto; text-align: left;
      }
      .modal-card.wide { max-width: 1100px; }
      .modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
      .label { color: var(--orange); font-size: 11px; letter-spacing: 0.12em; font-weight: 700; }
      .sheet { display: grid; grid-template-columns: 1.4fr 1fr; gap: 20px; align-items: start; }
      .sheet img { width: 100%; border-radius: 10px; border: 3px solid #fff; }
      .sheet-qs { display: flex; flex-direction: column; gap: 10px; }
      .q {
        text-align: left; font-size: 14px; line-height: 1.45; padding: 12px 14px; border-radius: 12px;
        background: var(--surface); border: 1px solid var(--line); color: var(--text); transition: border-color 0.15s ease;
      }
      .q:hover { border-color: var(--orange); }
      .q small { display: block; font-size: 10px; letter-spacing: 0.12em; color: var(--orange); margin-bottom: 4px; }
      .how-title { font-family: var(--serif); font-weight: 400; color: var(--orange); font-size: 34px; margin: 0 0 12px; }
      .how { padding-left: 20px; margin: 0 0 22px; color: rgba(255, 251, 235, 0.88); font-size: 14px; line-height: 1.6; }
      .how li { margin-bottom: 10px; }
      .how b { display: block; color: var(--cream); letter-spacing: 0.08em; font-size: 12px; text-transform: uppercase; }

      @media (min-width: 768px) {
        .collage { max-width: 380px; gap: 8px; }
        .subtitle { font-size: 15px; }
      }
      @media (max-width: 720px) {
        .sheet { grid-template-columns: 1fr; }
        .nav { gap: 12px; }
      }
      @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
    `,
  ],
})
export class LandingComponent {
  readonly previewSrc = 'assets/questions-preview.png';
  readonly questions = SAMPLE_QUESTIONS;
  imageMissing = false;
  menuOpen = false;
  previewOpen = false;
  howOpen = false;
  resetNote = '';

  /** Preview tiles: Day 1 / Day 2 tracks, sample questions, RAG pipeline. Framed tiles alternate. */
  readonly tiles: Tile[] = [
    { label: 'DAY 1 · FRI 27', value: 'Leadership & Impact', framed: true, tone: 'cream' },
    { label: 'ASK', value: 'Who speaks on Multi-Agent AI?', framed: false, tone: 'plain' },
    { label: 'DAY 2 · SAT 28', value: 'Upskill & Mentorship', framed: true, tone: 'cream' },
    { label: 'RAG STEP 1', value: 'Chunk the agenda', framed: false, tone: 'plain' },
    { label: 'TODAY 15:05', value: 'Cloud RAG vs on-prem AI', framed: true, tone: 'orange' },
    { label: 'RAG STEP 2', value: 'Retrieve sessions', framed: false, tone: 'plain' },
    { label: 'ASK', value: 'What is next after 15:50?', framed: true, tone: 'plain' },
    { label: 'RAG STEP 3', value: 'Grounded answer', framed: false, tone: 'plain' },
    { label: 'TEST · IT REFUSES', value: 'Wi-Fi password?', framed: true, tone: 'cream' },
  ];

  readonly linksTop: QuickLink[] = [
    { label: 'AI & Fintech', action: 'chat', questionId: 'ai-fintech' },
    { label: 'Governance & Trust', action: 'chat', questionId: 'governance' },
  ];
  readonly linksBottom: QuickLink[] = [
    { label: 'Boardroom & Wealth', action: 'chat', questionId: 'wealth' },
    { label: 'Next Up Today', action: 'chat', questionId: 'next-up' },
  ];

  constructor(private router: Router) {}

  goChat(questionId?: string) {
    this.closeAll();
    this.router.navigate(['/chat'], questionId ? { queryParams: { q: questionId } } : {});
  }

  runLink(l: QuickLink) {
    if (l.action === 'preview') this.openPreview();
    else if (l.action === 'how') this.openHow();
    else this.goChat(l.questionId);
  }

  openMenu() {
    this.resetNote = '';
    this.menuOpen = true;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  openPreview() {
    this.menuOpen = false;
    this.howOpen = false;
    this.previewOpen = true;
  }

  openHow() {
    this.menuOpen = false;
    this.previewOpen = false;
    this.howOpen = true;
  }

  closeModals() {
    this.previewOpen = false;
    this.howOpen = false;
  }

  resetSession() {
    try {
      sessionStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      /* storage unavailable: nothing to clear */
    }
    this.resetNote = 'Session cleared. Your next chat starts fresh.';
  }

  private closeAll() {
    this.menuOpen = false;
    this.closeModals();
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closeAll();
  }
}
