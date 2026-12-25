import { useRef } from "react";
import { RotateCw, X, Maximize2 } from "lucide-react";

/** A signature placed on a page. Box is in PDF points, top-left origin, as the page is shown. */
export interface Placement {
  id: string;
  sigId: string;
  page: number; // 1-based
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees clockwise
}

const MIN_WIDTH_PTS = 24;
const SNAP_DEG = 6;

function snapAngle(deg: number): number {
  const a = ((deg % 360) + 360) % 360;
  for (const s of [0, 90, 180, 270, 360]) if (Math.abs(a - s) <= SNAP_DEG) return s % 360;
  return Math.round(a);
}

type Gesture =
  | { kind: "move"; startX: number; startY: number; orig: Placement }
  | { kind: "resize"; cx: number; cy: number; startDist: number; orig: Placement }
  | { kind: "rotate"; cx: number; cy: number };

export function PlacedSignature({ p, url, label, scale, pageW, pageH, selected, onSelect, onChange, onDelete }: {
  p: Placement;
  url: string;
  label: string;
  scale: number; // CSS px per PDF point
  pageW: number;
  pageH: number;
  selected: boolean;
  onSelect: () => void;
  onChange: (next: Placement) => void;
  onDelete: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);

  // Keep the signature's centre on the page.
  const clamp = (n: Placement): Placement => {
    const cx = Math.min(Math.max(n.x + n.w / 2, 0), pageW);
    const cy = Math.min(Math.max(n.y + n.h / 2, 0), pageH);
    return { ...n, x: cx - n.w / 2, y: cy - n.h / 2 };
  };

  const centreOnScreen = () => {
    const r = el.current!.getBoundingClientRect(); // rotation-aware bounding box: its centre is the real centre
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
  };

  const begin = (e: React.PointerEvent, kind: Gesture["kind"]) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const { cx, cy } = centreOnScreen();
    if (kind === "move") gesture.current = { kind, startX: e.clientX, startY: e.clientY, orig: p };
    else if (kind === "resize") gesture.current = { kind, cx, cy, startDist: Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy)), orig: p };
    else gesture.current = { kind, cx, cy };
  };

  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "move") {
      const dx = (e.clientX - g.startX) / scale, dy = (e.clientY - g.startY) / scale;
      onChange(clamp({ ...g.orig, x: g.orig.x + dx, y: g.orig.y + dy }));
    } else if (g.kind === "resize") {
      const factor = Math.hypot(e.clientX - g.cx, e.clientY - g.cy) / g.startDist;
      const w = Math.max(MIN_WIDTH_PTS, Math.min(g.orig.w * factor, pageW * 1.5));
      const h = w * (g.orig.h / g.orig.w);
      const cx = g.orig.x + g.orig.w / 2, cy = g.orig.y + g.orig.h / 2;
      onChange({ ...g.orig, w, h, x: cx - w / 2, y: cy - h / 2 });
    } else {
      // Handle sits above the signature, so "up" is 0°.
      const deg = (Math.atan2(e.clientY - g.cy, e.clientX - g.cx) * 180) / Math.PI + 90;
      onChange({ ...p, rotation: snapAngle(deg) });
    }
  };

  const end = () => { gesture.current = null; };

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      onChange(clamp({ ...p, x: p.x + moves[e.key][0], y: p.y + moves[e.key][1] }));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onDelete();
    } else if (e.key.toLowerCase() === "r") {
      e.preventDefault();
      onChange({ ...p, rotation: snapAngle(p.rotation + (e.shiftKey ? -90 : 90)) });
    }
  };

  const handle = "absolute after:absolute after:-inset-2 w-6 h-6 rounded-full bg-card border border-primary text-link flex items-center justify-center shadow-sm touch-none";

  return (
    <div
      ref={el}
      role="button"
      tabIndex={0}
      aria-label={`${label} on page ${p.page}. Drag to move. Arrow keys move, R rotates, Delete removes.`}
      aria-pressed={selected}
      onFocus={onSelect}
      onKeyDown={onKey}
      onPointerDown={e => begin(e, "move")}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      className={`absolute touch-none select-none cursor-move focus:outline-none ${selected ? "outline outline-2 outline-primary/70 outline-offset-2 rounded-sm" : "hover:outline hover:outline-1 hover:outline-primary/40"}`}
      style={{ left: p.x * scale, top: p.y * scale, width: p.w * scale, height: p.h * scale, transform: `rotate(${p.rotation}deg)`, transformOrigin: "center" }}
    >
      <img src={url} alt="" draggable={false} className="w-full h-full pointer-events-none" />
      {selected && (
        <>
          <button type="button" aria-label="Rotate" title="Drag to rotate (snaps to straight angles)"
            onPointerDown={e => begin(e, "rotate")} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            className={`${handle} left-1/2 -top-9 -translate-x-1/2 cursor-grab`}><RotateCw size={12} /></button>
          <span className="absolute left-1/2 -top-3 h-3 w-px bg-primary/70 -translate-x-1/2 pointer-events-none" />
          <button type="button" aria-label="Resize" title="Drag to resize"
            onPointerDown={e => begin(e, "resize")} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
            className={`${handle} -right-3 -bottom-3 cursor-nwse-resize`}><Maximize2 size={11} className="rotate-90" /></button>
          <button type="button" aria-label="Remove signature"
            onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onDelete(); }}
            className={`${handle} -right-3 -top-3 border-destructive text-destructive`}><X size={12} /></button>
        </>
      )}
    </div>
  );
}
