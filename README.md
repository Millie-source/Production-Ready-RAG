# Production-Ready-RAG

Document Q&A assistant powered by Retrieval-Augmented Generation (RAG). Behind the scenes, it chunks, indexes, and semantically searches your PDF to deliver fast, source-grounded answers.

**Live demo:** https://bwai26-rag.vercel.app

Built for the talk *Building Production-Ready RAG Apps: Deploying Angular & Gemini on Firebase* (Women in Tech Summit Kenya 2026). Slides: [`talk-assets/Building-Production-Ready-RAG-Apps-25.pdf`](talk-assets/Building-Production-Ready-RAG-Apps-25.pdf).

## How it works

1. **Ingest:** read `functions/assets/story.pdf` and fingerprint it with SHA-256, so an unchanged file is never re-embedded.
2. **Chunk:** 1,200-character windows with a 200-character overlap.
3. **Embed:** `gemini-embedding-001` turns each chunk into a vector.
4. **Retrieve:** embed the question, rank chunks by cosine similarity, and keep the top-k.
5. **Generate:** a grounded prompt ("answer ONLY from these excerpts, otherwise say you don't know") sent through a model fallback chain with timeouts.

```
web/        Angular front end (landing + chat)
functions/  Firebase Cloud Functions backend (ensureRagIndex, chatWithRag) + Firestore
vercel/     The same pipeline as serverless functions; embeddings precomputed at build time
talk-assets/ Slides, diagrams and the case-study document
```

## Run locally (Firebase Emulator Suite)

Requires Node 20+, Java 21 (for the Firestore emulator) and the Firebase CLI.

1. Put your Gemini key (from https://aistudio.google.com/apikey) in `functions/.secret.local`. This file is git-ignored.
   ```
   GEMINI_API_KEY=your-key
   ```
2. Install and build:
   ```
   cd functions && npm install && npm run build && cd ..
   cd web && npm install && cd ..
   ```
3. Start the backend, then the front end, in two terminals:
   ```
   FUNCTIONS_DISCOVERY_TIMEOUT=120 firebase emulators:start --only functions,firestore
   cd web && npx ng serve
   ```
4. Open http://localhost:4200. The emulator dashboard is at http://127.0.0.1:4000.

On localhost the web app talks to the emulator automatically (see `web/src/app/services/rag.service.ts`).

## Deploy option A: Firebase (Blaze plan)

```
firebase use --add                               # pick your project
firebase functions:secrets:set GEMINI_API_KEY    # stored in Secret Manager
firebase deploy                                  # builds web + functions, deploys hosting + functions
```

Update `web/src/app/firebaseConfig.ts` with your project's web config first.

## Deploy option B: Vercel (free, no billing)

```
node vercel/scripts/build-index.js               # chunk + embed the PDF once -> vercel/api/_index.json
cd web && npx ng build && cd ..
rm -rf vercel/public && cp -r web/dist/web/browser vercel/public
cd vercel
vercel link
vercel env add GEMINI_API_KEY production
vercel deploy --prod
```

When deployed, the web app calls the same-origin `/api/index-status` and `/api/chat` endpoints.

## Change the document

Replace `functions/assets/story.pdf`.
- **Firebase:** the index rebuilds automatically, because the fingerprint changes.
- **Vercel:** rerun `build-index.js` and redeploy.

Image-only PDFs have no extractable text, so use OCR or multimodal RAG for those.

## Configuration

| Variable | Default |
|---|---|
| `GEMINI_API_KEY` | required |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.5-flash,gemini-3.8-flash` (fallback order) |
| `GEMINI_EMBED_MODEL` | `gemini-embedding-001` |
| `RAG_MAX_CHUNKS` | `200` (Firebase path) |
