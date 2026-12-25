import { useEffect, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import type { ToolDef } from "../../config/tools";
import type { ToolFile, ToolJob } from "../../hooks/useToolJob";
import { formatBytes } from "../../utils/format";
import { formatName, isImage, isPdf, plural } from "../../utils/fileTypes";
import { Bench } from "./Bench";
import { CompareSlider } from "./CompareSlider";
import { OptionFields, configToSend, defaultConfig, type Config } from "./OptionFields";
import { Cover, PageThumb, usePdf } from "./previews";

const PREVIEW_PAGES = 12;

/** One PDF on its own: its pages. */
function PdfPages({ file, onPages }: { file: File; onPages: (n: number) => void }) {
  const { doc, failed } = usePdf(file);
  useEffect(() => { if (doc) onPages(doc.numPages); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  if (failed) return <Cover file={file} className="h-64" />;
  if (!doc) return <div className="h-64" />;
  const shown = Math.min(doc.numPages, PREVIEW_PAGES);
  return (
    <>
      <div className={shown === 1 ? "flex justify-center" : "grid grid-cols-3 sm:grid-cols-4 gap-4"}>
        {Array.from({ length: shown }, (_, i) => <PageThumb key={i} doc={doc} page={i + 1} className={shown === 1 ? "h-[52vh] w-full" : "w-full aspect-[3/4]"} />)}
      </div>
      {doc.numPages > shown && <p className="mt-4 text-center text-sm text-foreground/75">and {plural(doc.numPages - shown, "more page")}</p>}
    </>
  );
}

function Row({ f, fact, job, comparing, onCompare, onPages, onSize }: {
  f: ToolFile; fact?: string; job: ToolJob; comparing?: boolean; onCompare?: () => void; onPages: (n: number) => void; onSize: (s: { w: number; h: number }) => void;
}) {
  const m = f.meta?.metrics;
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-4">
        <Cover file={f.file} className="w-14 h-14 shrink-0" onPages={onPages} onSize={onSize} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate" title={f.name}>{f.name}</p>
          <p className={`text-sm ${f.status === "failed" ? "text-destructive" : "text-foreground/70"}`}>
            {f.status === "failed" ? f.error
              : m ? (m.savings_percent > 0 ? `${formatBytes(m.original_size_bytes)} → ${formatBytes(m.compressed_size_bytes)}, ${Math.round(m.savings_percent)}% smaller` : `${formatBytes(m.original_size_bytes)}, already compact`)
              : <>{fact ? `${fact} · ` : ""}{formatBytes(f.size)}</>}
          </p>
        </div>
        {(f.status === "uploading" || f.status === "working") && <Loader2 size={16} className="animate-spin text-primary shrink-0" aria-label={f.status === "uploading" ? "Uploading" : "Working"} />}
        {f.status === "done" && onCompare && <button onClick={onCompare} aria-pressed={comparing} className="text-sm text-foreground/75 hover:text-foreground shrink-0">{comparing ? "Hide" : "Compare"}</button>}
        {f.status === "done" && f.output && !f.outputs && <button onClick={() => void job.save(f.output, f.name)} aria-label={`Download ${f.name}`} className="p-2 rounded-md text-primary hover:bg-primary/10 shrink-0"><Download size={16} /></button>}
        {job.phase === "edit" && <button onClick={() => job.remove(f.id)} aria-label={`Remove ${f.name}`} className="p-2 rounded-md text-foreground/60 hover:text-destructive shrink-0"><X size={16} /></button>}
      </div>
      {comparing && f.output && m && <div className="mt-4"><CompareSlider file={f.file} output={f.output} before={m.original_size_bytes} after={m.compressed_size_bytes} /></div>}
      {f.outputs && (
        <ul className="mt-3 rounded-lg border border-border divide-y divide-border max-h-[50vh] overflow-y-auto">
          {f.outputs.map(o => (
            <li key={o.ref} className="flex items-center gap-3 pl-4 pr-2 py-1.5 text-sm">
              <span className="flex-1 min-w-0 truncate text-foreground" style={{ fontFamily: "var(--font-mono)" }}>{o.name}</span>
              <span className="text-foreground/70 shrink-0">{formatBytes(o.size)}</span>
              <button onClick={() => void job.save(o.ref, o.name.split("/").pop() || o.name)} aria-label={`Download ${o.name}`} className="p-2 rounded-md text-primary hover:bg-primary/10"><Download size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function actionFor(tool: ToolDef, n: number, config: Config): string {
  switch (tool.id) {
    case "compress-pdf": return `Compress ${plural(n, "PDF")}`;
    case "image-compress": return `Compress ${plural(n, "image")}`;
    case "image-convert": return `Convert ${plural(n, "image")} to ${formatName(`x.${config.target_format}`)}`;
    case "pdf-to-jpg": return `Convert to ${formatName(`x.${config.format}`)}`;
    case "pdf-to-word": return `Convert ${plural(n, "PDF")} to Word`;
    case "zip-files": return `Zip ${plural(n, "file")}`;
    case "unzip-files": return n > 1 ? `Open ${n} archives` : "Open archive";
    default: return tool.name;
  }
}

/** Compress, convert, zip: a big preview for one file, a list for several. */
export function FilesView({ tool, job }: { tool: ToolDef; job: ToolJob }) {
  const [config, setConfig] = useState<Config>(() => defaultConfig(tool));
  const [target, setTarget] = useState<number | "">("");
  const [facts, setFacts] = useState<Record<string, string>>({});
  const [comparing, setComparing] = useState<string | null>(null);
  const learn = (id: string, fact: string) => setFacts(prev => (prev[id] === fact ? prev : { ...prev, [id]: fact }));
  const editing = job.phase === "edit";
  const archive = tool.id === "zip-files" || tool.id === "unzip-files";
  const only = job.files.length === 1 && !archive ? job.files[0] : null;
  const onlyMetrics = only?.meta?.metrics;

  // Saying "PNG to PNG" up front beats failing afterwards.
  const converting = tool.id === "image-convert";
  const same = converting ? job.ready.filter(f => formatName(f.name) === formatName(`x.${config.target_format}`)) : [];
  const factFor = (f: ToolFile) => [converting ? `${formatName(f.name)} → ${formatName(`x.${config.target_format}`)}` : "", facts[f.id]].filter(Boolean).join(" · ");

  return (
    <Bench tool={tool} job={job} surface={!!only} action={actionFor(tool, job.ready.length, config)}
      problem={same.length > 0 && same.length === job.ready.length ? `Already ${formatName(same[0].name)}. Pick another format.` : null}
      configFor={() => ({ ...configToSend(tool, config), ...(target ? { target_size_kb: target } : {}) })}
      settings={(tool.options.length > 0 || tool.id === "image-compress") && (
        <>
          <OptionFields tool={tool} config={config} onChange={setConfig} disabled={!editing || (tool.id === "image-compress" && !!target)} />
          {tool.id === "image-compress" && (
            <div>
              <label htmlFor="target" className="block text-sm font-semibold text-foreground mb-1.5">Or stay under</label>
              <div className="relative">
                <input id="target" type="number" min={1} value={target} placeholder="No limit" disabled={!editing} onChange={e => setTarget(e.target.value === "" ? "" : Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2 pr-10 rounded-lg border border-foreground/15 bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60" style={{ fontFamily: "var(--font-mono)" }} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-foreground/60 pointer-events-none">KB</span>
              </div>
              <p className="text-xs text-foreground/70 mt-1.5">We use the best quality that fits. This replaces the quality setting.</p>
            </div>
          )}
        </>
      )}>
      {only ? (
        <div key={only.id}>
          {only.status === "done" && tool.id === "image-compress" && onlyMetrics
            ? <CompareSlider file={only.file} output={only.output!} before={onlyMetrics.original_size_bytes} after={onlyMetrics.compressed_size_bytes} />
            : isPdf(only.name) ? <PdfPages file={only.file} onPages={n => learn(only.id, plural(n, "page"))} />
            : <Cover file={only.file} className="h-[52vh]" onSize={s => learn(only.id, `${s.w} × ${s.h}`)} />}
          <div className="mt-4 text-center">
            <p className="text-sm font-medium text-foreground truncate">{only.name}</p>
            <p className="text-sm text-foreground/75">{factFor(only) && `${factFor(only)} · `}{formatBytes(only.size)}</p>
            {only.error && <p className="text-sm text-destructive mt-1">{only.error}</p>}
          </div>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {job.files.map(f => (
              <Row key={f.id} f={f} job={job} fact={factFor(f)} onPages={n => learn(f.id, plural(n, "page"))} onSize={s => learn(f.id, `${s.w} × ${s.h}`)}
                comparing={comparing === f.id} onCompare={tool.id === "image-compress" && isImage(f.name) ? () => setComparing(c => (c === f.id ? null : f.id)) : undefined} />
            ))}
          </ul>
          {job.files.length > 1 && <p className="mt-4 pt-3 border-t border-border text-sm text-foreground/75">{plural(job.files.length, "file")}, {formatBytes(job.files.reduce((s, f) => s + f.size, 0))} in total</p>}
          {same.length > 0 && same.length < job.ready.length && <p className="mt-2 text-sm text-foreground/75">{plural(same.length, "picture")} {same.length === 1 ? "is" : "are"} already {formatName(same[0].name)} and won't be converted.</p>}
        </>
      )}
    </Bench>
  );
}
