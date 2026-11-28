/**
 * Curated one-click questions for the loaded document: the Women in Tech Summit Kenya 2026 agenda.
 * Shared by the landing page quick links (/chat?q=<id>) and the chat question grid.
 * The last one asks for something NOT in the agenda, to demo grounding (the app should refuse).
 */
export type SampleQuestion = { id: string; category: string; text: string };

export const SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: 'governance',
    category: 'GOVERNANCE & TRUST',
    text: 'Which sessions across Day 1 and Day 2 cover AI privacy, legal governance, and software security?',
  },
  {
    id: 'ai-fintech',
    category: 'AI & FINTECH',
    text: 'What AI talks are happening today, and who is speaking on Multi-Agent Systems and Retail SMEs?',
  },
  {
    id: 'compare',
    category: 'THOUGHT EXPERIMENT',
    text: 'Compare the two 15:05 sessions today: Cloud RAG with Angular & Gemini vs. on-premise AI without the cloud.',
  },
  {
    id: 'wealth',
    category: 'CAREER & WEALTH',
    text: 'Summarize the sessions focused on wealth design, boardroom influence, and transitioning into board roles.',
  },
  {
    id: 'next-up',
    category: 'NEXT UP TODAY',
    text: 'What happens immediately after Morara Millicent’s session at 15:50 today?',
  },
  {
    id: 'anti-hallucination',
    category: 'ANTI-HALLUCINATION TEST',
    text: 'What is the Wi-Fi password and exact lunch menu for Saturday?',
  },
];

/** Shown in the chat header / empty state. */
export const DOCUMENT_LABEL = 'STORY.PDF · WIT SUMMIT KENYA 2026 AGENDA';

/** sessionStorage key for the chat transcript (cleared by "Reset Session"). Bumped: new document. */
export const CHAT_STORAGE_KEY = 'tambua-chat-v2';
