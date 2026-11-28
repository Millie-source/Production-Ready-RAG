// GET|POST /api/index-status -> { status: 'ready', pdfSha256, chunkCount }
// The index is built at deploy time, so it is always ready once deployed.
const { status } = require('./_rag');

module.exports = (req, res) => {
  res.setHeader('cache-control', 'no-store');
  res.status(200).json(status());
};
