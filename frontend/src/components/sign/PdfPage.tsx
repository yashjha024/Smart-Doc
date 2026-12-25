import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "../../lib/pdf";

/** One PDF page, rendered by pdf.js while it is near the viewport.
 *  `children` are drawn on top in a box with the page's on-screen size. */
export function PdfPage({ doc, pageNumber, widthPts, heightPts, cssWidth, onPointerDownBlank, children }: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  widthPts: number;
  heightPts: number;
  cssWidth: number;
  onPointerDownBlank?: () => void;
  children?: ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [rendered, setRendered] = useState(false);
  const scale = cssWidth / widthPts;
  const cssHeight = heightPts * scale;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || cssWidth <= 0) {
      // A page's pixels take around 10 MB, so give them back once it's far off screen.
      if (canvas.current) { canvas.current.width = 0; canvas.current.height = 0; }
      setRendered(false);
      return;
    }
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * ratio });
      const c = canvas.current!;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      task = page.render({ canvas: c, viewport });
      try {
        await task.promise;
        if (!cancelled) setRendered(true);
      } catch { /* cancelled by a resize */ }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, pageNumber, visible, scale, cssWidth]);

  return (
    <div ref={wrap} className="relative mx-auto bg-white shadow-md rounded-sm" style={{ width: cssWidth, height: cssHeight }}
      onPointerDown={e => { if (e.target === e.currentTarget || e.target === canvas.current) onPointerDownBlank?.(); }}>
      <canvas ref={canvas} aria-label={`Page ${pageNumber}`} className="absolute inset-0 w-full h-full" />
      {!rendered && <div className="absolute inset-0 flex items-center justify-center text-xs text-neutral-600">Loading page {pageNumber}…</div>}
      <span className="font-data absolute -left-1 top-1 -translate-x-full text-xs text-muted-foreground hidden sm:block">{pageNumber}</span>
      {children}
    </div>
  );
}
