import { useRef, useState } from "react";
import { Home, ChevronRight, Upload, Lock, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ToolDef } from "../config/tools";
import { ACCENTS, GRID_BG } from "../config/accents";
import { Btn } from "../components/ui/Btn";
import { SignatureReport } from "../components/sign/SignatureReport";
import { api, type VerifyReport } from "../services/api";
import type { AppRoute } from "../types/navigation";

export function VerifyPdfPage({ tool, onNav }: { tool: ToolDef; onNav: (p: AppRoute) => void }) {
  const ta = ACCENTS[tool.accent];
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ name: string; report: VerifyReport } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const check = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) { toast.error("Please choose a PDF file"); return; }
    setBusy(true);
    try {
      const { file_id } = await api.uploadFile(file);
      setResult({ name: file.name, report: await api.verifySignatures(file_id) });
    } catch (err: any) {
      toast.error(err?.message || "Couldn't check this PDF");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 bg-background">
      <div className="pointer-events-none fixed inset-0 opacity-60" style={GRID_BG} />
      <input ref={input} type="file" accept=".pdf,application/pdf" className="hidden" onChange={e => { void check(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="relative pt-[64px]">
        <div className="max-w-3xl mx-auto px-5 lg:px-8 pb-24">
          <nav className="flex items-center gap-2 py-6 text-sm text-muted-foreground" aria-label="Breadcrumb">
            <button onClick={() => onNav("home")} className="hover:text-foreground transition-colors flex items-center gap-1"><Home size={13} /> All tools</button>
            <ChevronRight size={12} />
            <span className={`font-medium ${ta.icon}`}>{tool.name}</span>
          </nav>
          <div className="flex items-start gap-4 mb-8 pb-8 border-b border-border">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center border flex-shrink-0 ${ta.bg} ${ta.border}`}><tool.Icon size={20} className={ta.icon} /></div>
            <div className="flex-1">
              <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
                <h1 className="text-2xl font-semibold text-foreground tracking-tight" style={{ fontFamily: "var(--font-display)" }}>{tool.name}</h1>
                <span className={`text-[11px] px-2 py-0.5 rounded-full border font-semibold uppercase tracking-wider ${ta.bg} ${ta.border} ${ta.icon}`}>{tool.category}</span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">{tool.longDescription}</p>
            </div>
          </div>

          {result ? (
            <div className="space-y-5">
              <p className="text-sm font-semibold text-foreground truncate">{result.name}</p>
              <SignatureReport report={result.report} />
              <Btn v="secondary" onClick={() => setResult(null)}><RotateCcw size={13} /> Check another PDF</Btn>
            </div>
          ) : (
            <div role="button" tabIndex={0} aria-label="Choose a PDF to check"
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
              onClick={() => !busy && input.current?.click()}
              onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); void check(e.dataTransfer.files?.[0]); }}
              className={`flex flex-col items-center justify-center gap-4 p-12 rounded-2xl border-2 border-dashed transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${drag ? "border-primary/60 bg-primary/[0.04]" : "border-border hover:border-foreground/[0.20] hover:bg-foreground/[0.015]"}`}>
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center border bg-muted border-border">
                {busy ? <Loader2 size={22} className="animate-spin text-muted-foreground" /> : <Upload size={22} className="text-muted-foreground" />}
              </div>
              <div className="text-center">
                <p className="text-base font-semibold text-foreground mb-1">{busy ? "Checking signatures…" : "Drop a signed PDF here"}</p>
                <p className="text-sm text-muted-foreground">We'll tell you who signed it and whether it changed since</p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70"><Lock size={10} /> Files are automatically deleted after 1 hour</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
