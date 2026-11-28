import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';

/**
 * Landing page: split hero.
 * Left = value proposition + one primary action. Right = reference document preview (click to zoom).
 */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="page">
      <section class="hero">
        <!-- Left: value proposition & action -->
        <div class="copy">
          <span class="pill">AI Document Intelligence • Grounded RAG Demo</span>

          <h1 class="headline">
            Ask Your Document Anything —
            <span class="grad">Without Hallucinations.</span>
          </h1>

          <p class="subtitle">
            Explore the loaded PDF right away: tap a guided question or type your own.
            Every answer is retrieved from the document, and when the answer isn't there, it says so.
          </p>

          <button type="button" class="cta" (click)="proceedToChat()">
            Launch Interactive Chat <span aria-hidden="true">→</span>
          </button>

          <ol class="steps" aria-label="How it works">
            <li><span class="n">1</span>Pick a Question</li>
            <li class="arrow" aria-hidden="true">→</li>
            <li><span class="n">2</span>Semantic Retrieval</li>
            <li class="arrow" aria-hidden="true">→</li>
            <li><span class="n">3</span>Verified Answer</li>
          </ol>
        </div>

        <!-- Right: reference preview -->
        <div class="preview">
          <button
            type="button"
            class="frame"
            (click)="openZoom()"
            aria-label="Enlarge the reference document and sample prompts"
          >
            <img
              *ngIf="!imageMissing; else fallback"
              src="assets/questions-preview.png"
              alt="Reference document: Python for Data Engineering roadmap"
              (error)="imageMissing = true"
            />
            <ng-template #fallback>
              <div class="mock" aria-hidden="true">
                <div class="mock-title">Python for Data Engineering</div>
                <div class="mock-grid">
                  <span *ngFor="let a of mockAreas">{{ a }}</span>
                </div>
                <div class="mock-q">“Which tools are recommended for ETL?”</div>
                <div class="mock-q">“Where should a beginner start?”</div>
              </div>
            </ng-template>
            <span class="zoom-hint" aria-hidden="true">🔍 Click to zoom</span>
          </button>
          <span class="badge">Reference Document &amp; Sample Prompts</span>
        </div>
      </section>

      <!-- Lightbox -->
      <div
        *ngIf="zoomOpen"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        aria-label="Reference document preview"
        (click)="closeZoom()"
      >
        <button type="button" class="close" (click)="closeZoom()" aria-label="Close preview">✕</button>
        <img
          *ngIf="!imageMissing"
          src="assets/questions-preview.png"
          alt="Reference document: Python for Data Engineering roadmap"
          (click)="$event.stopPropagation()"
        />
        <p *ngIf="imageMissing" class="lb-missing">Preview image not available.</p>
      </div>
    </main>
  `,
  styles: [
    `
      :host {
        --bg: #0d0a1a; --surface: #17122b; --border: rgba(255, 255, 255, 0.1);
        --rose: #e11d48; --violet: #9333ea; --amber: #f59e0b;
        --text: #f8fafc; --muted: #cbd5e1;
        display: block;
      }
      .page {
        min-height: 100vh; background:
          radial-gradient(900px 500px at 85% 10%, rgba(147, 51, 234, 0.18), transparent 60%),
          radial-gradient(700px 400px at 0% 100%, rgba(225, 29, 72, 0.14), transparent 60%),
          var(--bg);
        color: var(--text); display: flex; align-items: center; justify-content: center;
        padding: 48px 24px; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      }
      .hero {
        width: 100%; max-width: 1240px; display: grid; gap: 56px; align-items: center;
        grid-template-columns: 1.15fr 0.85fr;
      }
      .hero > * { min-width: 0; }
      .pill {
        display: inline-block; padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 600;
        letter-spacing: 0.02em; color: var(--amber); background: rgba(245, 158, 11, 0.1);
        border: 1px solid rgba(245, 158, 11, 0.35);
      }
      .headline { font-size: clamp(34px, 4.6vw, 60px); line-height: 1.08; margin: 22px 0 18px; letter-spacing: -0.02em; font-weight: 800; }
      .grad { background: linear-gradient(90deg, var(--rose), var(--violet)); -webkit-background-clip: text; background-clip: text; color: transparent; }
      .subtitle { color: var(--muted); font-size: clamp(16px, 1.4vw, 19px); line-height: 1.65; max-width: 600px; margin: 0; }
      .cta {
        margin-top: 30px; border: 0; cursor: pointer; color: #fff; font-weight: 700; font-size: 17px;
        padding: 15px 26px; border-radius: 14px; background: linear-gradient(90deg, var(--rose), var(--violet));
        box-shadow: 0 10px 30px rgba(225, 29, 72, 0.3); transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .cta:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(147, 51, 234, 0.4); }
      .cta:active { transform: translateY(0); }
      button:focus-visible { outline: 3px solid var(--amber); outline-offset: 3px; }
      .steps { list-style: none; padding: 0; margin: 28px 0 0; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: var(--muted); font-size: 14px; }
      .steps li { display: flex; align-items: center; gap: 8px; }
      .steps .n {
        width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
        font-size: 12px; font-weight: 700; color: var(--bg); background: var(--amber);
      }
      .steps .arrow { color: rgba(203, 213, 225, 0.5); }
      .preview { position: relative; }
      .frame {
        display: block; width: 100%; padding: 12px; border-radius: 20px; cursor: zoom-in; position: relative;
        background: var(--surface); border: 1px solid var(--border); box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
        transition: transform 0.2s ease, border-color 0.2s ease;
      }
      .frame:hover { transform: translateY(-3px); border-color: rgba(245, 158, 11, 0.45); }
      .frame img { display: block; width: 100%; max-height: 64vh; object-fit: cover; object-position: top; border-radius: 12px; }
      .zoom-hint {
        position: absolute; right: 22px; bottom: 22px; font-size: 12px; font-weight: 600; color: var(--text);
        background: rgba(13, 10, 26, 0.85); border: 1px solid var(--border); padding: 6px 10px; border-radius: 999px;
      }
      .badge {
        position: absolute; left: -14px; top: -14px; font-size: 13px; font-weight: 700; color: #fff;
        padding: 8px 14px; border-radius: 12px; background: linear-gradient(90deg, var(--rose), var(--violet));
        box-shadow: 0 10px 24px rgba(225, 29, 72, 0.35);
      }
      .mock { border-radius: 12px; padding: 22px; background: #0f0b20; text-align: left; color: var(--text); }
      .mock-title { font-weight: 800; font-size: 20px; margin-bottom: 14px; }
      .mock-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; }
      .mock-grid span { font-size: 13px; padding: 10px; border-radius: 10px; background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
      .mock-q { font-size: 14px; padding: 10px 12px; margin-top: 8px; border-radius: 10px; border-left: 3px solid var(--amber); background: rgba(245, 158, 11, 0.08); }
      .lightbox {
        position: fixed; inset: 0; z-index: 50; background: rgba(5, 3, 12, 0.88); display: flex;
        align-items: center; justify-content: center; padding: 32px; cursor: zoom-out;
      }
      .lightbox img { max-width: 100%; max-height: 100%; border-radius: 12px; cursor: default; box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6); }
      .lb-missing { color: var(--muted); }
      .close {
        position: absolute; top: 18px; right: 18px; width: 44px; height: 44px; border-radius: 50%; cursor: pointer;
        border: 1px solid var(--border); background: var(--surface); color: var(--text); font-size: 18px;
      }
      @media (max-width: 900px) {
        .hero { grid-template-columns: 1fr; gap: 44px; }
        .badge { left: 8px; }
        .frame img { max-height: 46vh; }
      }
      @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
    `,
  ],
})
export class LandingComponent {
  imageMissing = false;
  zoomOpen = false;
  readonly mockAreas = ['Beginner Python', 'Data Manipulation', 'Python + Databases', 'ETL & Orchestration', 'PySpark & Big Data', 'Projects & Practice'];

  constructor(private router: Router) {}

  proceedToChat() {
    this.router.navigate(['/chat']);
  }

  openZoom() {
    this.zoomOpen = true;
  }

  closeZoom() {
    this.zoomOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closeZoom();
  }
}
