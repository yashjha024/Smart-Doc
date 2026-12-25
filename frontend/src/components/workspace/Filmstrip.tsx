import { AlertCircle, Check, Loader2, X } from "lucide-react";
import type { ToolJob } from "../../hooks/useToolJob";
import { Cover, type Size } from "./previews";

/** Small covers for switching between files when a tool shows one at a time. */
export function Filmstrip({ job, activeId, onSelect, onSize, badge }: {
  job: ToolJob; activeId: string; onSelect: (id: string) => void; onSize?: (id: string, s: Size) => void; badge?: (id: string) => string | null;
}) {
  if (job.files.length < 2) return null;
  return (
    <ul className="flex gap-3 overflow-x-auto pt-2 pb-1 mt-4" aria-label="Files">
      {job.files.map(f => (
        <li key={f.id} className="relative shrink-0 w-20">
          <button onClick={() => onSelect(f.id)} aria-pressed={f.id === activeId} aria-label={f.name}
            className={`w-20 h-20 rounded-lg p-1.5 bg-background border-2 transition-colors ${f.id === activeId ? "border-primary" : "border-transparent hover:border-foreground/20"}`}>
            <Cover file={f.file} className="w-full h-full" onSize={s => onSize?.(f.id, s)} />
          </button>
          <p className={`text-xs truncate mt-1 ${f.status === "failed" ? "text-destructive" : "text-foreground/70"}`} title={f.error ?? f.name}>{badge?.(f.id) ?? f.name}</p>
          <span className="absolute left-1 top-1 rounded-full bg-card empty:hidden">
            {(f.status === "uploading" || f.status === "working") && <Loader2 size={14} className="animate-spin text-link" aria-label="Working" />}
            {f.status === "done" && <Check size={16} className="text-foreground" aria-label="Done" />}
            {f.status === "failed" && <AlertCircle size={16} className="text-destructive" aria-label="Failed" />}
          </span>
          {job.phase === "edit" && (
            <button onClick={() => job.remove(f.id)} aria-label={`Remove ${f.name}`} className="absolute -right-1.5 -top-1.5 pointer-coarse:after:absolute pointer-coarse:after:-inset-2.5 w-6 h-6 rounded-full bg-card border border-border flex items-center justify-center text-foreground/70 hover:text-destructive"><X size={12} /></button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The file on show: the chosen one, or the first if that was removed. */
export const activeFile = (job: ToolJob, id: string | null) => job.files.find(f => f.id === id) ?? job.files[0];
