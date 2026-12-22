import { useEffect, useRef, useState } from "react";
import { Upload, PenLine, Type, X, Eraser, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Btn } from "../ui/Btn";
import { api } from "../../services/api";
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  // Revoke a cleaned preview only if it was never handed to the page (on close/unmount).
  const unusedUrl = useRef<string | null>(null);
  unusedUrl.current = cleaned?.url ?? null;
  useEffect(() => () => { if (unusedUrl.current) URL.revokeObjectURL(unusedUrl.current); }, []);

  // ── Upload: send the photo, let the server remove the background ──
  const clean = async (ref: string, ink: Ink) => {
    setBusy(true);
    try {
      const job = await runJob("clean-signature", [ref], { color: ink });
      const blob = await fetchOutput(job.output_files[0]);
      const meta = job.result_metadata?.tool_specific ?? {};
      const next = { ref: job.output_files[0], url: URL.createObjectURL(blob), aspect: (meta.width || 3) / (meta.height || 1) };
      setCleaned(prev => { if (prev) URL.revokeObjectURL(prev.url); return next; });
    } catch (err: any) {
      setCleaned(prev => { if (prev) URL.revokeObjectURL(prev.url); return null; });
      toast.error(err?.message || "Couldn't clean up this image");
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) { toast.error("Use a JPG, PNG or WebP image"); return; }
    setBusy(true);
    try {
      const { file_id } = await api.uploadFile(file);
      setPhotoRef(file_id);
      await clean(file_id, uploadInk);
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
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
    setBusy(true);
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
        if (!name.trim()) { toast.error("Type your name first"); return; }
        await document.fonts.load(`96px "${font}"`);
        canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d")!;
        ctx.font = `96px "${font}"`;
        canvas.width = Math.ceil(ctx.measureText(name).width) + 80; canvas.height = 200;
        ctx.font = `96px "${font}"`; ctx.fillStyle = INK[typeInk]; ctx.textBaseline = "middle";
        ctx.fillText(name, 40, 100);
      }
      const trimmed = await trimToPng(canvas);
      if (!trimmed) { toast.error("Draw your signature first"); return; }
      const ref = await uploadPng(trimmed.blob, tab === "draw" ? "drawn-signature.png" : "typed-signature.png");
      onDone({ id: crypto.randomUUID(), ref, url: URL.createObjectURL(trimmed.blob), aspect: trimmed.aspect, label: tab === "draw" ? "Drawn signature" : name.trim() });
    } catch (err: any) {
      toast.error(err?.message || "Couldn't save the signature");
    } finally {
      setBusy(false);
    }
  };

  const canFinish = !busy && (tab === "upload" ? !!cleaned : tab === "draw" ? hasInk : !!name.trim());
  const tabs: [Tab, string, typeof Upload][] = [["upload", "Upload", Upload], ["draw", "Draw", PenLine], ["type", "Type", Type]];
  const inkButtons = (value: Ink, set: (v: any) => void, options: Ink[]) => (
    <div className="flex gap-2" role="radiogroup" aria-label="Ink colour">
      {options.map(o => (
        <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => set(o)} disabled={busy}
          className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${value === o ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>
          {o !== "original" && <span className="w-2.5 h-2.5 rounded-full" style={{ background: INK[o] }} />}
          {o === "original" ? "Original" : o === "black" ? "Black" : "Blue"}
        </button>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Create your signature" onClick={e => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>Create your signature</h2>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-foreground/[0.05]"><X size={16} /></button>
        </div>

        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-muted/60" role="tablist">
            {tabs.map(([id, label, Icon]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} disabled={busy}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors ${tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-4">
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
                {cleaned && <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className="text-xs text-primary hover:underline">Choose another</button>}
              </div>
              <p className="text-xs text-muted-foreground">We remove the paper background automatically. The photo is deleted after an hour.</p>
            </>
          )}

          {tab === "draw" && (
            <>
              <div className="relative">
                <canvas ref={drawCanvas} aria-label="Signature drawing area" onPointerDown={startStroke} onPointerMove={moveStroke} onPointerUp={endStroke} onPointerCancel={endStroke}
                  className="w-full h-44 rounded-xl border border-border bg-background touch-none cursor-crosshair" />
                <div className="absolute left-6 right-6 bottom-10 border-b border-dashed border-muted-foreground/30 pointer-events-none" />
              </div>
              <div className="flex items-center justify-between">
                {inkButtons(drawInk, setDrawInk, ["black", "blue"])}
                <button type="button" onClick={clearDrawing} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Eraser size={12} /> Clear</button>
              </div>
            </>
          )}

          {tab === "type" && (
            <>
              <label htmlFor="sig-name" className="sr-only">Your name</label>
              <input id="sig-name" value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="Type your full name" autoFocus
                className="w-full px-3.5 py-2.5 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/60" />
              <div className="grid grid-cols-1 gap-2" role="radiogroup" aria-label="Signature style">
                {FONTS.map(f => (
                  <button key={f.family} type="button" role="radio" aria-checked={font === f.family} onClick={() => setFont(f.family)}
                    className={`flex items-center justify-between px-4 py-2 rounded-xl border transition-colors ${font === f.family ? "border-primary bg-primary/5" : "border-border hover:border-foreground/20"}`}>
                    <span className="text-2xl truncate" style={{ fontFamily: `"${f.family}", cursive`, color: INK[typeInk] }}>{name.trim() || "Your Name"}</span>
                    <span className="text-[11px] text-muted-foreground ml-3 shrink-0">{f.label}</span>
                  </button>
                ))}
              </div>
              {inkButtons(typeInk, setTypeInk, ["black", "blue"])}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border">
          <Btn v="ghost" onClick={onClose} disabled={busy}>Cancel</Btn>
          <Btn v="primary" onClick={finish} disabled={!canFinish}>{busy ? <Loader2 size={14} className="animate-spin" /> : null} Use this signature</Btn>
        </div>
      </div>
    </div>
  );
}
