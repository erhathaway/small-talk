// PDF.js ships no declaration for its worker. Importing it registers the
// Node message handler. We don't consume any of the worker's exports.
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {}
