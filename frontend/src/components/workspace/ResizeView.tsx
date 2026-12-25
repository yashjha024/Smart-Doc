import { useState } from "react";
import type { ToolDef } from "../../config/tools";
import type { ToolJob } from "../../hooks/useToolJob";
import { plural } from "../../utils/fileTypes";
import { resizedSize, type Size } from "../../utils/imageMath";
import { Bench } from "./Bench";
import { Filmstrip, activeFile } from "./Filmstrip";
import { OptionFields, configToSend, defaultConfig, type Config } from "./OptionFields";
import { Cover, useObjectUrl } from "./previews";

const MAX_SIDE = 12000; // same limit as the server

/** The picture at its new size, inside a dashed outline of its size now. */
function ResizeStage({ file, from, to, onSize, onError }: { file: File; from?: Size; to: Size | null; onSize: (s: Size) => void; onError: () => void }) {
  const url = useObjectUrl(file);
  if (!url) return null;
  const target = to ?? from;
  if (!from || !target) return <img src={url} alt="" onError={onError} onLoad={e => onSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="max-h-[52vh] mx-auto opacity-0" />;
  const w = Math.max(from.w, target.w), h = Math.max(from.h, target.h);
  return (
    <div className="relative mx-auto" style={{ width: `min(100%, calc(52vh * ${w / h}))`, aspectRatio: `${w} / ${h}` }}>
      <div className="absolute left-0 top-0 border-2 border-dashed border-foreground/25" style={{ width: `${(from.w / w) * 100}%`, height: `${(from.h / h) * 100}%` }} />
      <img src={url} alt={file.name} draggable={false} className="absolute left-0 top-0 max-w-none ring-1 ring-black/10 shadow-md" style={{ width: `${(target.w / w) * 100}%`, height: `${(target.h / h) * 100}%`, objectFit: "fill" }} />
    </div>
  );
}

export function ResizeView({ tool, job }: { tool: ToolDef; job: ToolJob }) {
  const [config, setConfig] = useState<Config>(() => defaultConfig(tool));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [unseen, setUnseen] = useState<Record<string, true>>({});
  const active = activeFile(job, activeId);
  const learnSize = (id: string, s: Size) => setSizes(prev => (prev[id] ? prev : { ...prev, [id]: s }));
  const target = (id: string) => (sizes[id] ? resizedSize(sizes[id], config) : null);
  const from = sizes[active.id], to = target(active.id);

  const noSize = config.mode !== "percent" && !config.width && !config.height;
  const tooBig = job.ready.map(f => target(f.id)).find(t => t && (t.w > MAX_SIDE || t.h > MAX_SIDE));

  return (
    <Bench tool={tool} job={job} action={`Resize ${plural(job.ready.length, "image")}`}
      problem={noSize ? "Enter a width, a height, or both" : tooBig ? `${tooBig.w} × ${tooBig.h} is too large. The limit is ${MAX_SIDE} px a side.` : null}
      configFor={() => configToSend(tool, config)}
      settings={<OptionFields tool={tool} config={config} onChange={setConfig} disabled={job.phase !== "edit"} />}>
      {unseen[active.id] ? <Cover file={active.file} className="h-64" />
        : <ResizeStage key={active.id} file={active.file} from={from} to={to} onSize={s => learnSize(active.id, s)} onError={() => setUnseen(prev => ({ ...prev, [active.id]: true }))} />}
      <p className="mt-4 text-center text-sm text-foreground/75" style={{ fontFamily: "var(--font-mono)" }}>
        {from ? <>{from.w} × {from.h}{to && <> → <span className="text-foreground font-medium">{to.w} × {to.h}</span></>}</> : unseen[active.id] ? "No preview for this format. It will still be resized." : " "}
      </p>
      {active.error && <p className="text-center text-sm text-destructive mt-1">{active.error}</p>}
      <Filmstrip job={job} activeId={active.id} onSelect={setActiveId} onSize={learnSize}
        badge={id => { const t = target(id); return t ? `${t.w} × ${t.h}` : null; }} />
    </Bench>
  );
}
