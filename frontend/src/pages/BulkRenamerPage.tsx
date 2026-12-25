import { useEffect, useState } from "react";
import { ArrowRight, Download, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { ToolDef } from "../config/tools";
import { Btn } from "../components/ui/Btn";
import { ToolHeader } from "../components/ui/ToolHeader";
import { api } from "../services/api";
import type { BulkRenameItemResult, DocumentRecord } from "../types/api";
import type { AppRoute } from "../types/navigation";
import { plural } from "../utils/fileTypes";
import { DropArea, FileDrop } from "../components/workspace/DropArea";
import { inputClass } from "../components/workspace/OptionFields";

const ACCEPT = ".pdf,.jpg,.jpeg,.png";
const SESSION_KEY = "fc-bulk-rename-docs";
// Must match the identifier labels in backend/app/services/identifier_service.py
const PLACEHOLDERS = ["{account_number}", "{certificate_number}", "{invoice_number}", "{receipt_number}", "{membership_id}", "{registration_number}"];

/** Only show documents uploaded in this browser tab (the server lists everyone's). */
function loadSessionIds(): number[] {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "[]"); } catch { return []; }
}
function saveSessionIds(ids: number[]) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(ids)); } catch { /* storage blocked */ }
}

/** "Missing detected values: account_number" becomes "No account number found". */
function readable(error: string | null): string {
  const missing = error?.match(/^Missing detected values: (.+)$/);
  return missing ? `No ${missing[1].replace(/_/g, " ").replace(/, /g, " or ")} found` : error ?? "Couldn't be renamed";
}

export function BulkRenamerPage({ tool, onNav }: { tool: ToolDef; onNav: (p: AppRoute) => void }) {
  const [sessionIds, setSessionIds] = useState<number[]>(loadSessionIds);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [template, setTemplate] = useState("{account_number}");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [busy, setBusy] = useState<null | "upload" | "rename" | "download">(null);
  const [results, setResults] = useState<Map<number, BulkRenameItemResult>>(new Map());

  const refresh = async (ids = sessionIds) => {
    if (ids.length === 0) { setDocuments([]); return; }
    try {
      const mine = await api.listDocuments(ids);
      setDocuments(mine);
      // Drop ids the cleanup has already removed.
      if (mine.length !== ids.length) {
        const alive = mine.map(d => d.id);
        setSessionIds(alive);
        saveSessionIds(alive);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't load your documents");
    }
  };

  useEffect(() => { void refresh(); }, []);

  const upload = async (files: File[]) => {
    const ok = files.filter(f => ACCEPT.split(",").some(ext => f.name.toLowerCase().endsWith(ext)));
    if (ok.length < files.length) toast.error(`${files.length - ok.length} file(s) skipped — use PDF, JPG or PNG`);
    if (ok.length === 0) return;
    setBusy("upload");
    const added: number[] = [];
    for (const file of ok) {
      try { added.push((await api.uploadRenameDocument(file)).id); }
      catch (err) { toast.error(err instanceof Error ? err.message : `${file.name} failed to upload`); }
    }
    const ids = [...sessionIds, ...added];
    setSessionIds(ids);
    saveSessionIds(ids);
    setSelected(prev => new Set([...prev, ...added]));
    await refresh(ids);
    setBusy(null);
  };

  const toggle = (id: number) => setSelected(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const allSelected = documents.length > 0 && selected.size === documents.length;
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(documents.map(d => d.id)));

  const rename = async () => {
    if (!template.trim()) { toast.error("Enter a naming template"); return; }
    setBusy("rename");
    try {
      const res = await api.bulkRename(Array.from(selected), template, prefix, suffix);
      setResults(prev => { const next = new Map(prev); res.results.forEach(r => next.set(r.document_id, r)); return next; });
      if (res.failed === 0) toast.success(`${res.successful} file${res.successful !== 1 ? "s" : ""} renamed`);
      else toast.error(`${res.successful} renamed, ${res.failed} not. The list shows why.`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk rename failed");
    } finally {
      setBusy(null);
    }
  };

  const download = async () => {
    setBusy("download");
    for (const doc of documents.filter(d => selected.has(d.id))) {
      try { await api.saveDocument(doc.id, doc.stored_filename); }
      catch { toast.error(`${doc.original_filename} is no longer available`); }
    }
    setBusy(null);
  };

  const ocrMissing = Array.from(results.values()).some(r => r.error?.includes("PaddleOCR is not installed"));
  const example = `${prefix}${template || "{account_number}"}${suffix}.pdf`;

  return (
    <div className="flex-1 bg-background pt-[64px]">
      <div className="max-w-6xl mx-auto px-5 lg:px-8 pb-20">
        <ToolHeader tool={tool} onNav={onNav} />
        {documents.length === 0 ? (
          busy === "upload"
            ? <p className="min-h-[56vh] flex items-center justify-center gap-2 text-foreground/75" role="status"><Loader2 size={18} className="animate-spin text-primary" /> Uploading…</p>
            : <DropArea accepts={ACCEPT} title="Drop the documents to rename" onFiles={f => void upload(f)} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 lg:gap-8 items-start">
            <FileDrop accepts={ACCEPT} onFiles={f => { if (!busy) void upload(f); }} className="min-w-0">
              {(open, dragging) => (
                <section aria-label="Your documents" className={`rounded-2xl border bg-card overflow-hidden ${dragging ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
                  <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-border text-sm">
                    <label className="text-sm flex items-center gap-3 text-foreground cursor-pointer">
                      <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={!!busy} className="accent-primary" />
                      {selected.size} of {plural(documents.length, "document")} selected
                    </label>
                    <button onClick={open} disabled={!!busy} className="text-sm flex items-center gap-1.5 font-medium text-primary hover:underline underline-offset-4 disabled:opacity-50"><Plus size={14} /> Add more</button>
                  </div>
                  <ul className="divide-y divide-border">
                    {documents.map(doc => {
                      const r = results.get(doc.id);
                      const renamed = doc.status.includes("rename") && doc.stored_filename !== doc.original_filename;
                      return (
                        <li key={doc.id}>
                          <label className="flex items-start gap-3 px-4 sm:px-6 py-3.5 cursor-pointer hover:bg-foreground/[0.02]">
                            <input type="checkbox" checked={selected.has(doc.id)} onChange={() => toggle(doc.id)} disabled={!!busy} className="mt-1 accent-primary" />
                            <span className="min-w-0 flex-1 grid sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-4 gap-y-1 items-center text-sm">
                              <span className={`truncate ${renamed ? "text-foreground/70" : "font-medium text-foreground"}`} title={doc.original_filename}>{doc.original_filename}</span>
                              <ArrowRight size={14} aria-hidden="true" className="hidden sm:block text-foreground/50" />
                              {renamed ? <span className="truncate font-medium text-teal-700 dark:text-teal-400" title={doc.stored_filename} style={{ fontFamily: "var(--font-mono)" }}>{doc.stored_filename}</span>
                                : r?.status === "failed" ? <span className="text-destructive">{readable(r.error)}</span>
                                : <span className="text-foreground/60">{busy === "rename" && selected.has(doc.id) ? "Reading…" : "Not renamed yet"}</span>}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </FileDrop>

            <aside aria-label="Naming" className="lg:sticky lg:top-[88px] space-y-5">
              <div>
                <label htmlFor="br-template" className="block text-sm font-semibold text-foreground mb-1.5">New name</label>
                <input id="br-template" value={template} onChange={e => setTemplate(e.target.value)} disabled={!!busy} className={inputClass} style={{ fontFamily: "var(--font-mono)" }} />
                <p className="text-xs text-foreground/70 mt-3 mb-1.5">Add something we find in the document:</p>
                <div className="flex flex-wrap gap-1.5">
                  {PLACEHOLDERS.map(p => (
                    <button key={p} type="button" onClick={() => setTemplate(t => t + p)} disabled={!!busy} className="text-xs px-2 py-1 rounded-md border border-foreground/15 text-foreground hover:border-primary hover:text-primary transition-colors disabled:opacity-60">{p.slice(1, -1).replace("_", " ")}</button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="br-prefix" className="block text-sm font-semibold text-foreground mb-1.5">Before</label>
                  <input id="br-prefix" value={prefix} onChange={e => setPrefix(e.target.value)} disabled={!!busy} placeholder="Cert_" className={inputClass} style={{ fontFamily: "var(--font-mono)" }} />
                </div>
                <div>
                  <label htmlFor="br-suffix" className="block text-sm font-semibold text-foreground mb-1.5">After</label>
                  <input id="br-suffix" value={suffix} onChange={e => setSuffix(e.target.value)} disabled={!!busy} placeholder="_2026" className={inputClass} style={{ fontFamily: "var(--font-mono)" }} />
                </div>
              </div>
              <p className="text-sm text-foreground/75 break-all" style={{ fontFamily: "var(--font-mono)" }}>{example}</p>
              <div className="space-y-2">
                <Btn v="primary" sz="lg" className="w-full justify-center" disabled={!!busy || selected.size === 0} onClick={rename}>{busy === "rename" ? <><Loader2 size={16} className="animate-spin" /> Reading…</> : `Rename ${plural(selected.size, "document")}`}</Btn>
                <Btn v="secondary" className="w-full justify-center" disabled={!!busy || selected.size === 0} onClick={download}><Download size={14} /> {busy === "download" ? "Downloading…" : "Download selected"}</Btn>
              </div>
              <p className="text-xs text-foreground/70">{ocrMissing ? "Scans and photos can't be read on this server. PDFs with real text work." : "Documents are deleted after an hour."}</p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
