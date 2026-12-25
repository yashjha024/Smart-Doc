// pdf.js is large, so it's only loaded when the Sign PDF page needs it.
import type { PDFDocumentProxy } from "pdfjs-dist";

let lib: Promise<typeof import("pdfjs-dist")> | null = null;
// One worker for every document. By default pdf.js starts a new one per file, and each
// loads 1.3 MB of code, so several PDFs at once took seconds to appear.
let worker: import("pdfjs-dist").PDFWorker | null = null;

function loadPdfJs() {
  lib ??= Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return lib;
}

/** Opens a PDF from a local File (no upload needed to preview it). */
export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  if (!worker || worker.destroyed) worker = new pdfjs.PDFWorker();
  return pdfjs.getDocument({ data, worker }).promise;
}

export type { PDFDocumentProxy };
