import { useEffect, useRef, useState } from "react";
import { File as FileIcon } from "lucide-react";
import { openPdf, type PDFDocumentProxy } from "../../lib/pdf";
import { formatName, isImage, isPdf } from "../../utils/fileTypes";

export interface Size { w: number; h: number }

/** True once the element has come near the viewport (and stays true). */
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setSeen(true); }, { rootMargin: "300px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return { ref, seen };
}

/** A local URL for a File or Blob, released when it changes or unmounts. */
export function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/** Opens a PDF from the local file. `doc` is null while loading; `failed` if it can't be read. */
export function usePdf(file: File | null) {
  const [state, setState] = useState<{ doc: PDFDocumentProxy | null; failed: boolean }>({ doc: null, failed: false });
  useEffect(() => {
    setState({ doc: null, failed: false });
    if (!file) return;
    let live = true;
    let opened: PDFDocumentProxy | null = null;
    openPdf(file).then(doc => {
      opened = doc;
      if (live) setState({ doc, failed: false });
      else void doc.loadingTask.destroy();
    }).catch(() => { if (live) setState({ doc: null, failed: true }); });
    return () => { live = false; void opened?.loadingTask.destroy(); };
  }, [file]);
  return state;
}

/** One PDF page scaled to fit its box, drawn when it comes into view. */
export function PageThumb({ doc, page, className = "" }: { doc: PDFDocumentProxy; page: number; className?: string }) {
  const { ref, seen } = useSeen<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    let task: { cancel: () => void } | null = null;
    (async () => {
      const p = await doc.getPage(page);
      if (!live || !ref.current || !canvas.current) return;
      const base = p.getViewport({ scale: 1 });
      const box = ref.current.getBoundingClientRect();
      const fit = Math.min((box.width - 4) / base.width, (box.height - 4) / base.height); // room for the edge
      const viewport = p.getViewport({ scale: fit * Math.min(window.devicePixelRatio || 1, 2) });
      canvas.current.width = Math.max(1, Math.floor(viewport.width));
      canvas.current.height = Math.max(1, Math.floor(viewport.height));
      const t = p.render({ canvas: canvas.current, viewport });
      task = t;
      await t.promise;
      if (live) setDrawn(true);
    })().catch(() => { /* the document was closed while drawing */ });
    return () => { live = false; task?.cancel(); };
  }, [doc, page, seen, ref]);
  return (
    <div ref={ref} className={`flex items-center justify-center overflow-hidden p-0.5 ${className}`}>
      <canvas ref={canvas} aria-hidden="true" className={`max-w-full max-h-full bg-white shadow-sm ring-1 ring-black/10 ${drawn ? "" : "opacity-0"}`} />
    </div>
  );
}

function NoPreview({ name, className }: { name: string; className: string }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-1 rounded-md bg-muted text-foreground/60 ${className}`}>
      <FileIcon size={18} aria-hidden="true" />
      <span className="text-xs" style={{ fontFamily: "var(--font-mono)" }}>{formatName(name)}</span>
    </div>
  );
}

function PdfCover({ file, className, onPages }: { file: File; className: string; onPages?: (n: number) => void }) {
  const { ref, seen } = useSeen<HTMLDivElement>();
  const { doc, failed } = usePdf(seen ? file : null);
  useEffect(() => { if (doc) onPages?.(doc.numPages); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className={className}>
      {doc ? <PageThumb doc={doc} page={1} className="w-full h-full" /> : failed ? <NoPreview name={file.name} className="w-full h-full" /> : null}
    </div>
  );
}

function ImageCover({ file, className, onSize }: { file: File; className: string; onSize?: (s: Size) => void }) {
  const url = useObjectUrl(file);
  const [failed, setFailed] = useState(false); // e.g. TIFF, which most browsers can't show
  if (failed) return <NoPreview name={file.name} className={className} />;
  return (
    <div className={`flex items-center justify-center ${className}`}>
      {url && <img src={url} alt="" draggable={false} onError={() => setFailed(true)}
        onLoad={e => onSize?.({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        className="max-w-full max-h-full object-contain ring-1 ring-black/10" />}
    </div>
  );
}

/** First page of a PDF, the picture itself, or the file type when neither can be shown. */
export function Cover({ file, className = "", onPages, onSize }: { file: File; className?: string; onPages?: (n: number) => void; onSize?: (s: Size) => void }) {
  if (isPdf(file.name)) return <PdfCover file={file} className={className} onPages={onPages} />;
  if (isImage(file.name)) return <ImageCover file={file} className={className} onSize={onSize} />;
  return <NoPreview name={file.name} className={className} />;
}
