import { useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import type { ToolDef } from "../../config/tools";
import type { ToolJob } from "../../hooks/useToolJob";
import { formatBytes } from "../../utils/format";
import { plural } from "../../utils/fileTypes";
import { Bench } from "./Bench";
import { OptionFields, configToSend, defaultConfig, type Config } from "./OptionFields";
import { Cover } from "./previews";

/** Merge PDF and Image to PDF: covers in the order they'll be joined. */
export function OrderView({ tool, job }: { tool: ToolDef; job: ToolJob }) {
  const merging = tool.id === "merge-pdf";
  const [config, setConfig] = useState<Config>(() => defaultConfig(tool));
  const [facts, setFacts] = useState<Record<string, string>>({});
  const [pages, setPages] = useState<Record<string, number>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const editing = job.phase === "edit";
  const n = job.ready.length;
  const allCounted = job.files.every(f => pages[f.id]);
  const total = job.files.reduce((s, f) => s + (pages[f.id] ?? 0), 0);

  return (
    <Bench tool={tool} job={job} configFor={() => configToSend(tool, config)}
      action={merging ? `Merge ${plural(n, "PDF")}` : `Make a PDF from ${plural(n, "image")}`}
      problem={merging && n < 2 ? "Add at least two PDFs" : null}
      settings={tool.options.length > 0 && <OptionFields tool={tool} config={config} onChange={setConfig} disabled={!editing} />}>
      <p className="mb-4 text-sm text-foreground/75">
        {merging && allCounted ? `${plural(job.files.length, "PDF")}, ${plural(total, "page")} in total. ` : ""}{editing && job.files.length > 1 && <><span className="pointer-coarse:hidden">Drag to change the order.</span><span className="hidden pointer-coarse:inline">Use the arrows to change the order.</span></>}
      </p>
      <ol className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
        {job.files.map((f, i) => (
          <li key={f.id} draggable={editing && job.files.length > 1}
            onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", f.name); setDragId(f.id); }}
            onDragOver={e => { if (dragId) { e.preventDefault(); if (dragId !== f.id) job.move(dragId, i); } }}
            onDrop={e => { if (dragId) { e.preventDefault(); setDragId(null); } }} onDragEnd={() => setDragId(null)}
            className={`group relative rounded-lg bg-background/80 border p-3 ${dragId === f.id ? "opacity-40 border-primary" : "border-border"} ${editing && job.files.length > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}>
            <span className="font-data absolute left-3 top-3 z-10 min-w-6 h-6 px-1.5 rounded-md bg-foreground text-background text-xs flex items-center justify-center">{i + 1}</span>
            <Cover file={f.file} className="w-full h-40"
              onPages={c => { setPages(p => ({ ...p, [f.id]: c })); setFacts(p => ({ ...p, [f.id]: plural(c, "page") })); }}
              onSize={s => setFacts(p => ({ ...p, [f.id]: `${s.w} × ${s.h}` }))} />
            <p className="mt-2.5 text-sm font-medium text-foreground truncate" title={f.name}>{f.name}</p>
            <p className={`text-xs ${f.status === "failed" ? "text-destructive" : "text-foreground/70"}`}>
              {f.status === "failed" ? f.error : <>{facts[f.id] ? `${facts[f.id]} · ` : ""}{formatBytes(f.size)}</>}
            </p>
            {(f.status === "uploading" || f.status === "working") && <Loader2 size={14} className="absolute right-3 bottom-3 animate-spin text-link" aria-label="Working" />}
            {editing && (
              <div className="flex items-center justify-between mt-2 -mx-1 pointer-coarse:-mx-2 -mb-1">
                <div className="flex">
                  <button onClick={() => job.move(f.id, i - 1)} disabled={i === 0} aria-label={`Move ${f.name} earlier`} className="tap p-1.5 rounded-md text-foreground/70 hover:bg-foreground/[0.06] disabled:opacity-25"><ChevronLeft size={16} /></button>
                  <button onClick={() => job.move(f.id, i + 1)} disabled={i === job.files.length - 1} aria-label={`Move ${f.name} later`} className="tap p-1.5 rounded-md text-foreground/70 hover:bg-foreground/[0.06] disabled:opacity-25"><ChevronRight size={16} /></button>
                </div>
                <button onClick={() => job.remove(f.id)} aria-label={`Remove ${f.name}`} className="tap p-1.5 rounded-md text-foreground/70 hover:text-destructive hover:bg-foreground/[0.06]"><X size={15} /></button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Bench>
  );
}
