import type { ReactNode } from "react";
import { Download, Loader2, Plus } from "lucide-react";
import type { ToolJob, ToolFile } from "../../hooks/useToolJob";
import type { ToolDef } from "../../config/tools";
import { formatBytes } from "../../utils/format";
import { plural } from "../../utils/fileTypes";
import { GRID_BG } from "../../config/accents";
import { Btn } from "../ui/Btn";
import { FileDrop } from "./DropArea";
import type { Config } from "./OptionFields";

/** Real sizes before and after, for tools that report them. */
export function measured(files: ToolFile[]) {
  const withSizes = files.filter(f => f.meta?.metrics);
  if (withSizes.length === 0) return null;
  const before = withSizes.reduce((s, f) => s + f.meta.metrics.original_size_bytes, 0);
  const after = withSizes.reduce((s, f) => s + f.meta.metrics.compressed_size_bytes, 0);
  return { before, after, percent: before > 0 ? Math.round((1 - after / before) * 100) : 0 };
}

function Results({ tool, job, editable }: { tool: ToolDef; job: ToolJob; editable: boolean }) {
  const { done, failed, combined, files } = job;
  const ok = combined ? files.length > 0 : done.length > 0;
  if (!ok) {
    return (
      <div className="space-y-4" role="status">
        <div>
          <h2 className="text-xl font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>That didn't work</h2>
          <p className="text-sm text-destructive mt-1.5">{job.error ?? failed[0]?.error ?? "Something went wrong."}</p>
        </div>
        <Btn v="primary" className="w-full justify-center" onClick={job.edit}>Change and try again</Btn>
        <button onClick={job.clear} className="w-full text-sm text-foreground/70 hover:text-foreground">Use different files</button>
      </div>
    );
  }
  const sizes = measured(done);
  const inside = done.reduce((n, f) => n + (f.outputs?.length ?? 0), 0);
  const headline =
    tool.id === "merge-pdf" ? `${plural(files.length, "PDF")} merged`
    : tool.id === "image-to-pdf" ? `PDF with ${plural(combined?.meta?.page_count ?? files.length, "page")}`
    : tool.id === "zip-files" ? `${plural(files.length, "file")} zipped`
    : tool.id === "unzip-files" ? `${plural(inside, "file")} inside`
    : tool.id === "pdf-to-jpg" ? plural(done.reduce((n, f) => n + (f.meta?.tool_specific?.page_count ?? 1), 0), "picture")
    : sizes ? (sizes.percent > 0 ? `${sizes.percent}% smaller` : "Already compact")
    : `${plural(done.length, "file")} ready`;
  const count = inside || (combined ? 1 : done.length);
  return (
    <div className="space-y-4" role="status">
      <div>
        <h2 className="text-2xl font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>{headline}</h2>
        {sizes && (
          <p className="text-sm text-foreground/75 mt-1" style={{ fontFamily: "var(--font-mono)" }}>
            {sizes.percent > 0 ? `${formatBytes(sizes.before)} → ${formatBytes(sizes.after)}` : `${formatBytes(sizes.before)}. It can't be made smaller at this setting.`}
          </p>
        )}
        {failed.length > 0 && <p className="text-sm text-destructive mt-1.5">{plural(failed.length, "file")} couldn't be processed. The reason is next to each one.</p>}
      </div>
      <Btn v="primary" sz="lg" className="w-full justify-center" onClick={() => void job.saveAll()}><Download size={16} /> {count > 1 ? `Download all ${count}` : "Download"}</Btn>
      <div className="flex justify-between text-sm">
        {editable && <button onClick={job.edit} className="text-sm text-foreground/70 hover:text-foreground">{editLabel(tool)}</button>}
        <button onClick={job.clear} className="text-sm text-foreground/70 hover:text-foreground">Start over</button>
      </div>
      <p className="text-xs text-foreground/65">Results are deleted after an hour.</p>
    </div>
  );
}

const editLabel = (tool: ToolDef) => (tool.orderMatters ? "Change the order" : "Change settings");

/** The working layout of every tool: your files on the left, one panel of controls on the right. */
export function Bench({ tool, job, action, problem, settings, configFor, children, surface = true }: {
  tool: ToolDef;
  job: ToolJob;
  /** What the main button says, e.g. "Merge 3 PDFs". */
  action: string;
  /** Why the tool can't run yet, or null. */
  problem?: string | null;
  settings?: ReactNode;
  configFor: (f: ToolFile | null) => Config;
  children: ReactNode;
  /** Draw the grid behind the files (for previews, not for lists). */
  surface?: boolean;
}) {
  const working = job.phase === "working";
  const running = job.files.filter(f => f.ref);
  const finishedCount = running.filter(f => f.status !== "working").length;
  const uploadFailed = job.failed.filter(f => !f.ref).length;
  const blocked = job.uploading ? null : job.ready.length === 0 ? "None of these files could be uploaded" : problem;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 lg:gap-8 items-start pb-20">
      <FileDrop accepts={tool.accepts} onFiles={f => { if (job.phase === "edit") job.add(f); }} className="min-w-0">
        {(open, dragging) => (
          <section aria-label="Your files" className={`rounded-2xl border overflow-hidden bg-card transition-colors ${dragging && job.phase === "edit" ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
            <div className="p-4 sm:p-6 min-h-[340px]" style={surface ? GRID_BG : undefined}>{children}</div>
            {job.phase === "edit" && (
              <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-t border-border text-sm">
                <button onClick={open} className="text-sm flex items-center gap-1.5 font-medium text-primary hover:underline underline-offset-4"><Plus size={14} /> Add {job.files.length ? "more" : "files"}</button>
                <button onClick={job.clear} className="text-sm text-foreground/70 hover:text-destructive transition-colors">Remove all</button>
              </div>
            )}
          </section>
        )}
      </FileDrop>

      <aside className="lg:sticky lg:top-[88px] space-y-5" aria-label={job.phase === "finished" ? "Results" : "Settings"}>
        {job.phase === "expired" ? (
          <div className="space-y-4" role="status">
            <div>
              <h2 className="text-xl font-semibold text-foreground" style={{ fontFamily: "var(--font-display)" }}>These results have expired</h2>
              <p className="text-sm text-foreground/75 mt-1.5">Files are deleted after an hour. Yours are still open here, so you can run them again.</p>
            </div>
            <Btn v="primary" className="w-full justify-center" onClick={job.uploadAgain}>Use the same files again</Btn>
            <button onClick={job.clear} className="w-full text-sm text-foreground/70 hover:text-foreground">Start over</button>
          </div>
        ) : job.phase === "finished" ? <Results tool={tool} job={job} editable={!!settings || !!tool.orderMatters} /> : (
          <>
            {settings}
            <div className="space-y-2">
              <Btn v="primary" sz="lg" className="w-full justify-center" disabled={working || job.uploading || !!blocked} onClick={() => void job.start(configFor)}>
                {working ? <><Loader2 size={16} className="animate-spin" /> {tool.combinesFiles || running.length === 1 ? "Working…" : `${finishedCount} of ${running.length} done`}</>
                  : job.uploading ? <><Loader2 size={16} className="animate-spin" /> Uploading…</> : action}
              </Btn>
              <p className="text-sm text-foreground/70 min-h-5" aria-live="polite">
                {!working && blocked}{!working && !blocked && uploadFailed > 0 && `${plural(uploadFailed, "file")} didn't upload and will be left out.`}
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
