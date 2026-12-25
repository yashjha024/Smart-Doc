import { useRef, useState } from "react";
import type { ToolDef } from "../../config/tools";
import type { ToolJob } from "../../hooks/useToolJob";
import { plural } from "../../utils/fileTypes";
import { croppedSize, type Box, type Size } from "../../utils/imageMath";
import { Bench } from "./Bench";
import { Filmstrip, activeFile } from "./Filmstrip";
import { Choices } from "./OptionFields";
import { Cover, useObjectUrl } from "./previews";

const RATIOS = [
  { value: "free", label: "Free", hint: "Any shape" },
  { value: "1:1", label: "1:1", hint: "Square" },
  { value: "4:3", label: "4:3", hint: "Classic photo" },
  { value: "3:2", label: "3:2", hint: "Camera" },
  { value: "16:9", label: "16:9", hint: "Widescreen" },
  { value: "4:5", label: "4:5", hint: "Portrait post" },
  { value: "9:16", label: "9:16", hint: "Story" },
];
const MIN = 0.03;
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = (typeof HANDLES)[number];

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/** Frame height for a width, both as fractions of the picture; null when any shape is allowed. */
function lockFor(ratio: string, size: Size): number | null {
  if (ratio === "free") return null;
  const [rw, rh] = ratio.split(":").map(Number);
  return (size.w * rh) / (rw * size.h);
}

/** The starting frame: most of the picture, or the largest that fits the ratio. */
function startingBox(ratio: string, size: Size): Box {
  const lock = lockFor(ratio, size);
  const width = lock ? Math.min(1, 1 / lock) : 0.8;
  const height = lock ? width * lock : 0.8;
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

function dragHandle(o: Box, handle: Handle, dx: number, dy: number, lock: number | null): Box {
  const west = handle.includes("w"), east = handle.includes("e"), north = handle.includes("n"), south = handle.includes("s");
  let x1 = o.x, y1 = o.y, x2 = o.x + o.width, y2 = o.y + o.height;
  if (west) x1 = clamp(x1 + dx, 0, x2 - MIN);
  if (east) x2 = clamp(x2 + dx, x1 + MIN, 1);
  if (north) y1 = clamp(y1 + dy, 0, y2 - MIN);
  if (south) y2 = clamp(y2 + dy, y1 + MIN, 1);
  if (lock) {
    // Grow from the opposite corner, as far as the picture allows.
    const ax = west ? x2 : x1, ay = north ? y2 : y1;
    const width = Math.min(Math.max(x2 - x1, (y2 - y1) / lock), west ? ax : 1 - ax, (north ? ay : 1 - ay) / lock);
    const height = width * lock;
    x1 = west ? ax - width : ax; x2 = x1 + width;
    y1 = north ? ay - height : ay; y2 = y1 + height;
  }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

const HANDLE_STYLE: Record<Handle, string> = {
  nw: "left-0 top-0 cursor-nwse-resize", n: "left-1/2 top-0 cursor-ns-resize", ne: "left-full top-0 cursor-nesw-resize",
  e: "left-full top-1/2 cursor-ew-resize", se: "left-full top-full cursor-nwse-resize", s: "left-1/2 top-full cursor-ns-resize",
  sw: "left-0 top-full cursor-nesw-resize", w: "left-0 top-1/2 cursor-ew-resize",
};

function CropStage({ file, size, box, lock, disabled, onSize, onError, onChange }: {
  file: File; size?: Size; box?: Box; lock: number | null; disabled: boolean;
  onSize: (s: Size) => void; onError: () => void; onChange: (b: Box) => void;
}) {
  const url = useObjectUrl(file);
  const picture = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle | "move"; x: number; y: number; from: Box } | null>(null);

  const begin = (e: React.PointerEvent, handle: Handle | "move") => {
    if (disabled || !box) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, from: box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !picture.current) return;
    const r = picture.current.getBoundingClientRect();
    const dx = (e.clientX - d.x) / r.width, dy = (e.clientY - d.y) / r.height;
    onChange(d.handle === "move"
      ? { ...d.from, x: clamp(d.from.x + dx, 0, 1 - d.from.width), y: clamp(d.from.y + dy, 0, 1 - d.from.height) }
      : dragHandle(d.from, d.handle, dx, dy, lock));
  };
  const end = () => { drag.current = null; };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled || !box) return;
    const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
    if (!by) return;
    e.preventDefault();
    onChange(e.shiftKey ? dragHandle(box, "se", by[0], by[1], lock)
      : { ...box, x: clamp(box.x + by[0], 0, 1 - box.width), y: clamp(box.y + by[1], 0, 1 - box.height) });
  };
  const events = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  const place = box && { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` };
  return (
    <div className="flex justify-center">
      <div ref={picture} className="relative select-none">
        {url && <img src={url} alt={file.name} draggable={false} onError={onError}
          onLoad={e => onSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="block max-w-full max-h-[60vh]" />}
        {place && size && (
          <>
            {/* Clipped to the picture, so the shade around the frame stops at its edges. */}
            <div className="absolute inset-0 overflow-hidden">
              <div tabIndex={disabled ? -1 : 0} role="group" onKeyDown={onKey} onPointerDown={e => begin(e, "move")} {...events}
                aria-label="Crop frame. Arrow keys move it, Shift and arrow keys resize it."
                className={`absolute outline outline-2 -outline-offset-2 outline-white focus-visible:outline-primary touch-none ${disabled ? "" : "cursor-move"}`}
                style={{ ...place, boxShadow: "0 0 0 100vmax rgba(17,17,16,0.6)" }}>
                <span className="absolute inset-y-0 left-1/3 w-1/3 border-x border-white/35 pointer-events-none" />
                <span className="absolute inset-x-0 top-1/3 h-1/3 border-y border-white/35 pointer-events-none" />
              </div>
            </div>
            {!disabled && (
              <div className="absolute pointer-events-none" style={place}>
                {HANDLES.filter(h => !lock || h.length === 2).map(h => (
                  <span key={h} onPointerDown={e => begin(e, h)} {...events}
                    className={`absolute w-8 h-8 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-auto touch-none ${HANDLE_STYLE[h]}`}>
                    <span className="w-3 h-3 rounded-full bg-white border-2 border-primary shadow" />
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function CropView({ tool, job }: { tool: ToolDef; job: ToolJob }) {
  const [ratio, setRatio] = useState("free");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const [unseen, setUnseen] = useState<Record<string, true>>({}); // files the browser can't show
  const active = activeFile(job, activeId);
  const editing = job.phase === "edit";

  const learnSize = (id: string, s: Size) => setSizes(prev => (prev[id] ? prev : { ...prev, [id]: s }));
  const boxOf = (id: string): Box | undefined => boxes[id] ?? (sizes[id] ? startingBox(ratio, sizes[id]) : undefined);
  const box = boxOf(active.id);
  const size = sizes[active.id];
  const out = box && size ? croppedSize(size, box) : null;

  const blind = job.ready.find(f => unseen[f.id]);
  const waiting = job.ready.some(f => !unseen[f.id] && !sizes[f.id]);

  return (
    <Bench tool={tool} job={job} action={`Crop ${plural(job.ready.length, "image")}`}
      problem={blind && ratio === "free" ? `Your browser can't show ${blind.name}. Pick a ratio to crop it from the centre.` : waiting ? "Opening your pictures…" : null}
      configFor={f => { const b = f && boxOf(f.id); return b ? { box: b } : { ratio, position: "center" }; }}
      settings={<Choices label="Shape" name="ratio" choices={RATIOS} value={ratio} disabled={!editing} onChange={r => { setRatio(r); setBoxes({}); }} />}>
      <div>
        {unseen[active.id] ? <Cover file={active.file} className="h-64" /> : (
          <CropStage key={active.id} file={active.file} size={size} box={box} lock={size ? lockFor(ratio, size) : null} disabled={!editing}
            onSize={s => learnSize(active.id, s)} onError={() => setUnseen(prev => ({ ...prev, [active.id]: true }))}
            onChange={b => setBoxes(prev => ({ ...prev, [active.id]: b }))} />
        )}
      </div>
      <p className="mt-4 text-center text-sm text-foreground/75" style={{ fontFamily: "var(--font-mono)" }}>
        {size && out ? <>{size.w} × {size.h} → <span className="text-foreground font-medium">{out.w} × {out.h}</span></> : " "}
      </p>
      {active.error && <p className="text-center text-sm text-destructive mt-1">{active.error}</p>}
      <Filmstrip job={job} activeId={active.id} onSelect={setActiveId} onSize={learnSize} />
    </Bench>
  );
}
