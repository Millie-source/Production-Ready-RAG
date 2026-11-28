// Build-time indexer: PDF -> text -> chunks -> embeddings -> api/_index.json
// Runs once before deploy, so the live API never re-reads or re-embeds the document.
// Usage (from repo root): node vercel/scripts/build-index.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PDFParse } = require(path.resolve(__dirname, '../../functions/node_modules/pdf-parse'));

const ROOT = path.resolve(__dirname, '../..');
const PDF_PATH = path.join(ROOT, 'functions/assets/story.pdf');
const OUT_PATH = path.join(ROOT, 'vercel/api/_index.json');
const EMBED_MODEL = 'gemini-embedding-001';
const EMBED_DIMS = 768; // smaller vectors: ~4x less JSON to load than the 3072 default, same ranking quality for small docs

function readKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const local = fs.readFileSync(path.join(ROOT, 'functions/.secret.local'), 'utf8');
  return local.match(/GEMINI_API_KEY=(\S+)/)[1];
}

// Same chunker as functions/src/index.ts: 1200-char windows, 200-char overlap.
function chunkText(text, chunkSize = 1200, overlap = 200) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const chunks = [];
  let i = 0;
  while (i < cleaned.length) {
    const end = Math.min(i + chunkSize, cleaned.length);
    const chunk = cleaned.slice(i, end).trim();
    if (chunk) chunks.push(chunk);
    if (end === cleaned.length) break;
    i = Math.max(0, end - overlap);
  }
  return chunks;
}

async function embed(key, text) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        content: { parts: [{ text }] },
        taskType: 'RETRIEVAL_DOCUMENT',
        outputDimensionality: EMBED_DIMS,
      }),
    }
  );
  if (!res.ok) throw new Error(`embed failed ${res.status}: ${await res.text()}`);
  return (await res.json()).embedding.values;
}

(async () => {
  const key = readKey();
  const pdf = fs.readFileSync(PDF_PATH);
  const { text } = await new PDFParse({ data: pdf }).getText();
  const chunks = chunkText(text);
  const items = [];
  for (const [chunkIndex, chunk] of chunks.entries()) {
    items.push({ chunkIndex, text: chunk, embedding: (await embed(key, chunk)).map((v) => +v.toFixed(6)) });
  }
  const index = {
    pdfSha256: crypto.createHash('sha256').update(pdf).digest('hex'),
    embedModel: EMBED_MODEL,
    embedDims: EMBED_DIMS,
    builtAt: new Date().toISOString(),
    chunks: items,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(index));
  console.log(`Indexed ${items.length} chunks -> ${path.relative(ROOT, OUT_PATH)}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
