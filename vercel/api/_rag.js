// Shared RAG logic for the Vercel serverless functions.
// Same pipeline as functions/src/index.ts, minus Firestore: the index is a static JSON file
// built at deploy time, loaded once per warm instance and kept in memory.
const index = require('./_index.json');

const EMBED_MODEL = index.embedModel;
const EMBED_DIMS = index.embedDims;
// Ordered fallback chain: overloaded (503), rate-limited (429) or retired (404) -> try the next model.
const CHAT_MODELS = (process.env.GEMINI_CHAT_MODEL ||
  'gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.5-flash,gemini-3.8-flash')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const MODEL_TIMEOUT_MS = 15000; // an overloaded model can hang instead of failing fast
const MAX_MESSAGE_CHARS = 1000; // public endpoint: cap input to protect the Gemini quota
const CONTEXT_LIMIT_CHARS = 12000;

const API = 'https://generativelanguage.googleapis.com/v1beta/models';

function apiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) throw Object.assign(new Error('Server is missing GEMINI_API_KEY.'), { httpStatus: 500 });
  return key;
}

async function gemini(model, method, body, timeoutMs = MODEL_TIMEOUT_MS) {
  const res = await fetch(`${API}/${model}:${method}`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey(), 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const err = new Error(`${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Current date/time in Nairobi, so questions like "what is on today?" resolve correctly.
function nowInNairobi() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}

function cosineSimilarity(a, b) {
  let dot = 0, na = 0, nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

async function embedQuery(text) {
  const json = await gemini(EMBED_MODEL, 'embedContent', {
    content: { parts: [{ text }] },
    taskType: 'RETRIEVAL_QUERY',
    outputDimensionality: EMBED_DIMS,
  });
  return json.embedding.values;
}

async function generateWithFallback(prompt) {
  let lastErr = null;
  for (const model of CHAT_MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const json = await gemini(model, 'generateContent', { contents: [{ parts: [{ text: prompt }] }] });
        const text = (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
        return { text, model };
      } catch (err) {
        lastErr = err;
        if (![429, 500, 503].includes(err.status)) break; // 404 or timeout: next model straight away
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); // short backoff, then retry
      }
    }
  }
  throw lastErr || new Error('All chat models failed.');
}

async function answer(message, topK = 6) {
  const userMessage = typeof message === 'string' ? message.trim().slice(0, MAX_MESSAGE_CHARS) : '';
  if (!userMessage) throw Object.assign(new Error('Missing `message` string.'), { httpStatus: 400 });
  const k = Number.isFinite(+topK) ? Math.min(Math.max(+topK, 1), 12) : 6;

  // 1. Retrieve: embed the question, rank every chunk by cosine similarity, keep top-k.
  const queryEmbedding = await embedQuery(userMessage);
  const top = index.chunks
    .map((c) => ({ chunkIndex: c.chunkIndex, text: c.text, score: cosineSimilarity(queryEmbedding, c.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);

  // 2. Augment: pack the best excerpts into a bounded context window.
  const parts = [];
  let used = 0;
  for (const [i, c] of top.entries()) {
    const part = `Excerpt ${i + 1}:\n${c.text}\n`;
    if (used + part.length > CONTEXT_LIMIT_CHARS) break;
    used += part.length;
    parts.push(part);
  }

  // 3. Generate: grounded prompt with an explicit "I don't know" escape hatch.
  const prompt = `You are a helpful assistant that answers questions using ONLY the provided document excerpts.
If the answer cannot be found in the excerpts, say: "I don't know based on the provided document."
Today (Africa/Nairobi time) is ${nowInNairobi()}. Use this only to interpret words like "today", "now" or "next"; every fact must still come from the excerpts.

Question:
${userMessage}

Document excerpts:
${parts.join('\n')}`;

  const { text, model } = await generateWithFallback(prompt);
  return { status: 'ok', answer: text, model, sources: top.map((c) => ({ chunkIndex: c.chunkIndex })) };
}

function status() {
  return { status: 'ready', pdfSha256: index.pdfSha256, chunkCount: index.chunks.length };
}

module.exports = { answer, status };
