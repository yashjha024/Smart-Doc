import { useEffect, useRef, useState } from "react";
import { Upload, PenLine, Type, X, Eraser, Loader2 } from "lucide-react";
import { Btn } from "../ui/Btn";
import { api } from "../../services/api";
import { onArrowKeys } from "../../utils/arrowKeys";
import { inputClass } from "../workspace/OptionFields";
import { fetchOutput, runJob } from "../../services/jobs";

/** A ready-to-place signature: uploaded to the server (ref) with a local preview. */
export interface SignatureAsset {
  id: string;
  ref: string;
  url: string;
  aspect: number; // width / height
  label: string;
}

type Tab = "upload" | "draw" | "type";
type Ink = "original" | "black" | "blue";

const INK: Record<Exclude<Ink, "original">, string> = { black: "#141419", blue: "#1234a0" };
const FONTS = [
  { family: "Caveat", label: "Casual" },
  { family: "Dancing Script", label: "Flowing" },
  { family: "Great Vibes", label: "Formal" },
];

/** Crops a canvas to its non-transparent pixels and returns a PNG. */
async function trimToPng(canvas: HTMLCanvasElement): Promise<{ blob: Blob; aspect: number } | null> {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 8;
  const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
  const sw = Math.min(width, maxX + pad) - sx, sh = Math.min(height, maxY + pad) - sy;
  const out = document.createElement("canvas");
  out.width = sw; out.height = sh;
  out.getContext("2d")!.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  const blob = await new Promise<Blob | null>(r => out.toBlob(r, "image/png"));
  return blob ? { blob, aspect: sw / sh } : null;
}

async function uploadPng(blob: Blob, name: string): Promise<string> {
  const { file_id } = await api.uploadFile(new File([blob], name, { type: "image/png" }));
  return file_id;
}

export function SignatureMaker({ onDone, onClose }: { onDone: (s: SignatureAsset) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("upload");
  const [busy, setBusy] = useState(false);
  // Shown inside the dialog: toasts would sit behind it, out of reach.
  const [problem, setProblem] = useState<string | null>(null);

  // Upload tab state
  const [photoRef, setPhotoRef] = useState<string | null>(null);
  const [uploadInk, setUploadInk] = useState<Ink>("original");
  const [cleaned, setCleaned] = useState<{ ref: string; url: string; aspect: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Draw tab state
  const drawCanvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const [drawInk, setDrawInk] = useState<Exclude<Ink, "original">>("black");
  const [hasInk, setHasInk] = useState(false);

  // Type tab state
  const [name, setName] = useState("");
  const [font, setFont] = useState(FONTS[0].family);
  const [typeInk, setTypeInk] = useState<Exclude<Ink, "original">>("blue");

  // A native modal dialog keeps focus inside it. Give focus back to where it came from on close.
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    const opener = document.activeElement as HTMLElement | null;
    d.showModal();
    d.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
    return () => { d.close(); opener?.focus({ preventScroll: true }); };
  }, []);

  // Revoke a cleaned preview only if it was never handed to the page (on close/unmount).
  const unusedUrl = useRef<string | null>(null);
  unusedUrl.current = cleaned?.url ?? null;
  useEffect(() => () => { if (unusedUrl.current) URL.revokeObjectURL(unusedUrl.current); }, []);

  // ── Upload: send the photo, let the server remove the background ──
  const clean = async (ref: string, ink: Ink) => {
    setBusy(true); setProblem(null);
    try {
      const job = await runJob("clean-signature", [ref], { color: ink });
      const blob = await fetchOutput(job.output_files[0]);
      const meta = job.result_metadata?.tool_specific ?? {};
      const next = { ref: job.output_files[0], url: URL.createObjectURL(blob), aspect: (meta.width || 3) / (meta.height || 1) };
      setCleaned(prev => { if (prev) URL.revokeObjectURL(prev.url); return next; });
    } catch (err: any) {
      setCleaned(prev => { if (prev) URL.revokeObjectURL(prev.url); return null; });
      setProblem(err?.message || "Couldn't clean up this image");
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) { setProblem("Use a JPG, PNG or WebP image"); return; }
    setBusy(true); setProblem(null);
    try {
      const { file_id } = await api.uploadFile(file);
      setPhotoRef(file_id);
      await clean(file_id, uploadInk);
    } catch (err: any) {
      setProblem(err?.message || "Upload failed");
      setBusy(false);
    }
  };

  // ── Draw: pointer events work for mouse, touch and stylus ──
  useEffect(() => {
    const c = drawCanvas.current;
    if (!c || tab !== "draw") return;
    const ratio = window.devicePixelRatio || 1;
    const rect = c.getBoundingClientRect();
    c.width = rect.width * ratio; c.height = rect.height * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    setHasInk(false);
  }, [tab]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const startStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = point(e);
  };
  const moveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const p = point(e);
    const ctx = e.currentTarget.getContext("2d")!;
    ctx.strokeStyle = INK[drawInk];
    // Pressure-aware width for pens; steady width for mouse and touch.
    ctx.lineWidth = e.pointerType === "pen" && e.pressure > 0 ? 1.5 + e.pressure * 3.5 : 3;
    ctx.beginPath(); ctx.moveTo(drawing.current.x, drawing.current.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    drawing.current = p;
    setHasInk(true);
  };
  const endStroke = () => { drawing.current = null; };
  const clearDrawing = () => {
    const c = drawCanvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setHasInk(false);
  };

  // ── Finish ──
  const finish = async () => {
    setBusy(true); setProblem(null);
    try {
      if (tab === "upload") {
        if (!cleaned) return;
        unusedUrl.current = null; // the page owns this preview URL now
        onDone({ id: crypto.randomUUID(), ref: cleaned.ref, url: cleaned.url, aspect: cleaned.aspect, label: "Uploaded signature" });
        return;
      }
      let canvas: HTMLCanvasElement;
      if (tab === "draw") {
        canvas = drawCanvas.current!;
      } else {
        if (!name.trim()) { setProblem("Type your name first"); return; }
        await document.fonts.load(`96px "${font}"`);
        canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d")!;
        ctx.font = `96px "${font}"`;
        canvas.width = Math.ceil(ctx.measureText(name).width) + 80; canvas.height = 200;
        ctx.font = `96px "${font}"`; ctx.fillStyle = INK[typeInk]; ctx.textBaseline = "middle";
        ctx.fillText(name, 40, 100);
      }
      const trimmed = await trimToPng(canvas);
      if (!trimmed) { setProblem("Draw your signature first"); return; }
      const ref = await uploadPng(trimmed.blob, tab === "draw" ? "drawn-signature.png" : "typed-signature.png");
      onDone({ id: crypto.randomUUID(), ref, url: URL.createObjectURL(trimmed.blob), aspect: trimmed.aspect, label: tab === "draw" ? "Drawn signature" : name.trim() });
    } catch (err: any) {
      setProblem(err?.message || "Couldn't save the signature");
    } finally {
      setBusy(false);
    }
  };

  const canFinish = !busy && (tab === "upload" ? !!cleaned : tab === "draw" ? hasInk : !!name.trim());
  const tabs: [Tab, string, typeof Upload][] = [["upload", "Upload", Upload], ["draw", "Draw", PenLine], ["type", "Type", Type]];
  const inkButtons = (value: Ink, set: (v: any) => void, options: Ink[]) => (
    <div className="flex gap-2" role="radiogroup" aria-label="Ink colour" onKeyDown={onArrowKeys}>
      {options.map(o => (
        <button key={o} type="button" role="radio" aria-checked={value === o} tabIndex={value === o ? 0 : -1} onClick={() => { if (!busy) set(o); }} aria-disabled={busy}
          className={`px-3 py-1.5 pointer-coarse:min-h-11 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${value === o ? "border-primary bg-primary/10 text-link" : "border-border text-muted-foreground hover:text-foreground"}`}>
          {o !== "original" && <span className="w-2.5 h-2.5 rounded-full" style={{ background: INK[o] }} />}
          {o === "original" ? "Original" : o === "black" ? "Black" : "Blue"}
        </button>
      ))}
    </div>
  );

  return (
    <dialog ref={dialog} aria-labelledby="maker-title"
      onCancel={e => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (!busy) onClose(); }}
      onClose={e => { if (!e.currentTarget.open) onClose(); }}
      onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-border bg-card text-foreground shadow-2xl backdrop:bg-black/50">
      <div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 id="maker-title" className="font-display text-base text-foreground">Create your signature</h2>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-foreground/[0.05]"><X size={16} /></button>
        </div>

        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/60" role="tablist" aria-label="How to make it" onKeyDown={onArrowKeys}>
            {tabs.map(([id, label, Icon]) => (
              <button key={id} role="tab" id={`maker-${id}`} aria-controls="maker-panel" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => { setTab(id); setProblem(null); }} disabled={busy}
                className={`flex items-center justify-center gap-1.5 py-2 pointer-coarse:min-h-11 rounded-lg text-sm font-medium transition-colors ${tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        <div id="maker-panel" role="tabpanel" aria-labelledby={`maker-${tab}`} className="p-5 space-y-4">
          {tab === "upload" && (
            <>
              <input ref={fileInput} type="file" accept=".jpg,.jpeg,.png,.webp" className="hidden" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}
                className="w-full h-40 rounded-xl border-2 border-dashed border-border hover:border-foreground/20 flex items-center justify-center overflow-hidden bg-[repeating-conic-gradient(var(--muted)_0%_25%,transparent_0%_50%)] [background-size:16px_16px]">
                {busy ? <Loader2 size={22} className="animate-spin text-muted-foreground" />
                  : cleaned ? <img src={cleaned.url} alt="Your signature with the background removed" className="max-h-32 max-w-[90%] object-contain" />
                  : <span className="text-sm text-muted-foreground text-center px-6"><Upload size={18} className="mx-auto mb-2" />Upload a photo or scan of your signature on plain paper</span>}
              </button>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                {inkButtons(uploadInk, (v: Ink) => { setUploadInk(v); if (photoRef) void clean(photoRef, v); }, ["original", "black", "blue"])}
                {cleaned && <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className="tap text-sm text-link hover:underline">Choose another</button>}
              </div>
              <p className="text-xs text-muted-foreground">We remove the paper background automatically. The photo is deleted after an hour.</p>
            </>
          )}

          {tab === "draw" && (
            <>
              <div className="relative">
                <canvas ref={drawCanvas} aria-label="Signature drawing area" onPointerDown={startStroke} onPointerMove={moveStroke} onPointerUp={endStroke} onPointerCancel={endStroke}
                  className="w-full h-44 rounded-xl border border-border bg-white touch-none cursor-crosshair" />
                <div className="absolute left-6 right-6 bottom-10 border-b border-dashed border-muted-foreground/30 pointer-events-none" />
              </div>
              <div className="flex items-center justify-between">
                {inkButtons(drawInk, setDrawInk, ["black", "blue"])}
                <button type="button" onClick={clearDrawing} className="tap text-sm text-muted-foreground hover:text-foreground gap-1"><Eraser size={12} /> Clear</button>
              </div>
            </>
          )}

          {tab === "type" && (
            <>
              <div>
                <label htmlFor="sig-name" className="block text-sm font-semibold text-foreground mb-1">Your full name</label>
                <input id="sig-name" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="name" className={inputClass} />
              </div>
              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Signature style" onKeyDown={onArrowKeys}>
                {FONTS.map(f => (
                  <button key={f.family} type="button" role="radio" aria-checked={font === f.family} tabIndex={font === f.family ? 0 : -1} onClick={() => setFont(f.family)}
                    className={`flex items-center justify-between px-4 py-2 rounded-lg border bg-white transition-colors ${font === f.family ? "border-primary ring-2 ring-primary" : "border-border hover:border-foreground/40"}`}>
                    <span className="text-2xl truncate" style={{ fontFamily: `"${f.family}", cursive`, color: INK[typeInk] }}>{name.trim() || "Your Name"}</span>
                    <span className="text-xs text-neutral-600 ml-3 shrink-0">{f.label}</span>
                  </button>
                ))}
              </div>
              {inkButtons(typeInk, setTypeInk, ["black", "blue"])}
            </>
          )}
        </div>

        <p role="alert" className="px-5 pb-4 text-sm text-destructive empty:hidden">{problem}</p>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <Btn v="ghost" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn v="primary" onClick={finish} disabled={!canFinish}>{busy ? <Loader2 size={14} className="animate-spin" /> : null} Use this signature</Btn>
        </div>
      </div>
    </dialog>
  );
}
