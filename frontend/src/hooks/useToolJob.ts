import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ToolDef } from "../config/tools";
import { api, ExpiredFileError } from "../services/api";
import { runJob } from "../services/jobs";
import { acceptedExtensions, describeAccepts } from "../utils/fileTypes";

/** One file in a tool, from upload to result. Keeps the original File so previews are local. */
export interface ToolFile {
  id: string;
  file: File;
  name: string;
  size: number;
  status: "uploading" | "ready" | "working" | "done" | "failed";
  error?: string;
  /** Server reference of the upload. */
  ref?: string;
  /** Server reference of the result. */
  output?: string;
  /** Several results from one input (files extracted from an archive). */
  outputs?: { ref: string; name: string; size: number }[];
  meta?: any;
}

export type Phase = "edit" | "working" | "finished" | "expired";

const PARALLEL = 4;

/** Runs `fn` over items, a few at a time. */
async function pool<T>(items: T[], fn: (item: T) => Promise<void>, size = PARALLEL) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) await fn(next);
  }));
}

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

/** Uploading, processing and downloading for one tool. Mount one per tool (use a key). */
export function useToolJob(tool: ToolDef) {
  const [files, setFiles] = useState<ToolFile[]>([]);
  const [phase, setPhase] = useState<Phase>("edit");
  /** The single result of tools that join files (merge, zip, images to PDF). */
  const [combined, setCombined] = useState<{ ref: string; meta: any } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Bumped on reset and unmount, so late answers from an abandoned run are ignored.
  const run = useRef(0);
  useEffect(() => () => { run.current++; }, []);

  const patch = useCallback((id: string, change: Partial<ToolFile>) =>
    setFiles(prev => prev.map(f => (f.id === id ? { ...f, ...change } : f))), []);

  const upload = async (items: ToolFile[]) => {
    await pool(items, async item => {
      try {
        const { file_id } = await api.uploadFile(item.file);
        patch(item.id, { status: "ready", ref: file_id, error: undefined });
      } catch (err) {
        patch(item.id, { status: "failed", error: message(err, "Upload failed") });
      }
    });
  };

  const add = (incoming: File[]) => {
    // Dropped files bypass the picker's filter, so check extensions here too.
    const allowed = acceptedExtensions(tool.accepts);
    const ok = allowed ? incoming.filter(f => allowed.some(ext => f.name.toLowerCase().endsWith(ext))) : incoming;
    const skipped = incoming.length - ok.length;
    if (skipped > 0) toast.error(`Skipped ${skipped} file${skipped > 1 ? "s" : ""}. ${tool.name} takes ${describeAccepts(tool.accepts)}.`);
    if (ok.length === 0) return;
    const items: ToolFile[] = ok.map(file => ({ id: Math.random().toString(36).slice(2, 12), file, name: file.name, size: file.size, status: "uploading" }));
    setFiles(prev => [...prev, ...items]);
    void upload(items);
  };

  const remove = (id: string) => setFiles(prev => prev.filter(f => f.id !== id));

  /** Moves a file to sit where `beforeIndex` is now. */
  const move = (id: string, toIndex: number) => setFiles(prev => {
    const from = prev.findIndex(f => f.id === id);
    if (from < 0 || toIndex < 0 || toIndex >= prev.length || from === toIndex) return prev;
    const next = [...prev];
    next.splice(toIndex, 0, ...next.splice(from, 1));
    return next;
  });

  /** `configFor` gets each file, or null for tools that join all files into one job. */
  const start = async (configFor: (file: ToolFile | null) => Record<string, any>) => {
    const ready = files.filter(f => f.ref && (f.status === "ready" || f.status === "done"));
    if (ready.length === 0) return;
    const id = ++run.current;
    const current = () => run.current === id;
    setError(null);
    setCombined(null);
    setPhase("working");
    setFiles(prev => prev.map(f => (ready.some(r => r.id === f.id) ? { ...f, status: "working", error: undefined, output: undefined, outputs: undefined, meta: undefined } : f)));

    if (tool.combinesFiles) {
      try {
        const job = await runJob(tool.id, ready.map(f => f.ref!), configFor(null));
        if (!current()) return;
        setCombined({ ref: job.output_files[0], meta: job.result_metadata?.tool_specific });
        setFiles(prev => prev.map(f => (f.status === "working" ? { ...f, status: "done" } : f)));
      } catch (err) {
        if (!current()) return;
        setError(message(err, "Something went wrong"));
        setFiles(prev => prev.map(f => (f.status === "working" ? { ...f, status: "ready" } : f)));
      }
    } else {
      // One job per file, so one bad file doesn't stop the others.
      await pool(ready, async f => {
        try {
          const job = await runJob(tool.id, [f.ref!], configFor(f));
          if (current()) patch(f.id, { status: "done", output: job.output_files[0], outputs: job.result_metadata?.tool_specific?.outputs, meta: job.result_metadata });
        } catch (err) {
          if (current()) patch(f.id, { status: "failed", error: message(err, "Something went wrong") });
        }
      });
    }
    if (current()) setPhase("finished");
  };

  /** Back to the settings with the same files. */
  const edit = () => {
    setPhase("edit");
    setCombined(null);
    setError(null);
    setFiles(prev => prev.map(f => (f.ref ? { ...f, status: "ready", error: undefined, output: undefined, outputs: undefined, meta: undefined } : f)));
  };

  /** After the 60-minute cleanup: upload the same files again and carry on. */
  const uploadAgain = () => {
    const again = files.map(f => ({ ...f, status: "uploading" as const, ref: undefined, output: undefined, outputs: undefined, meta: undefined, error: undefined }));
    setFiles(again);
    setCombined(null);
    setError(null);
    setPhase("edit");
    void upload(again);
  };

  const clear = () => {
    run.current++;
    setFiles([]);
    setCombined(null);
    setError(null);
    setPhase("edit");
  };

  const save = async (ref: string | undefined, fallbackName: string) => {
    if (!ref) return false;
    try {
      await api.saveFile(ref, fallbackName);
      return true;
    } catch (err) {
      if (err instanceof ExpiredFileError) setPhase("expired");
      else toast.error(message(err, "Download failed"));
      return false;
    }
  };

  const saveAll = async () => {
    if (combined) { await save(combined.ref, `${tool.id}`); return; }
    for (const f of files.filter(f => f.status === "done")) {
      const items = f.outputs ? f.outputs.map(o => ({ ref: o.ref, name: o.name.split("/").pop() || o.name })) : [{ ref: f.output!, name: f.name }];
      for (const item of items) if (!(await save(item.ref, item.name))) return;
    }
  };

  return {
    files, phase, combined, error,
    uploading: files.some(f => f.status === "uploading"),
    ready: files.filter(f => f.status === "ready"),
    done: files.filter(f => f.status === "done"),
    failed: files.filter(f => f.status === "failed"),
    add, remove, move, start, edit, uploadAgain, clear, save, saveAll,
  };
}

export type ToolJob = ReturnType<typeof useToolJob>;
