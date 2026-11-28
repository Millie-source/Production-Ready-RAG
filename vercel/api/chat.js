// POST /api/chat  { message, topK } -> { status, answer, sources }
const { answer } = require('./_rag');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ status: 'error', message: 'Use POST.' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    res.status(200).json(await answer(body.message, body.topK));
  } catch (err) {
    console.error(err);
    res.status(err.httpStatus || 502).json({ status: 'error', message: err.httpStatus ? err.message : 'The AI model is busy. Please try again.' });
  }
};
