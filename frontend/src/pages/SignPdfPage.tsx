import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Home, ChevronRight, Upload, Lock, Plus, Copy, Trash2, RotateCw, Download, RotateCcw, Loader2, CheckCircle2, AlertCircle, Info } from "lucide-react";
import { toast } from "sonner";
import { ToolDef } from "../config/tools";
import { ACCENTS, GRID_BG } from "../config/accents";
import { Btn } from "../components/ui/Btn";
import { PdfPage } from "../components/sign/PdfPage";
import { PlacedSignature, type Placement } from "../components/sign/PlacedSignature";
import { SignatureMaker, type SignatureAsset } from "../components/sign/SignatureMaker";
import { openPdf, type PDFDocumentProxy } from "../lib/pdf";
import { api, ExpiredFileError, type CertificateSignResult, type VerifyReport } from "../services/api";
import { CertificatePanel, EMPTY_CERTIFICATE, certificateProblem, type CertificateOptions } from "../components/sign/CertificatePanel";
import { SignatureReport } from "../components/sign/SignatureReport";
import { runJob } from "../services/jobs";
import type { AppRoute } from "../types/navigation";

type Step = "upload" | "place" | "signing" | "done" | "error";
const MAX_PAGE_WIDTH = 820;
const DEFAULT_SIG_WIDTH = 170; // PDF points (~6 cm)

const uid = () => Math.random().toString(36).slice(2, 10);

export function SignPdfPage({ tool, onNav }: { tool: ToolDef; onNav: (p: AppRoute) => void }) {
  const ta = ACCENTS[tool.accent];
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<{ w: number; h: number }[]>([]);
  const pdfRef = useRef<Promise<string> | null>(null);
  const [signatures, setSignatures] = useState<SignatureAsset[]>([]);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [makerOpen, setMakerOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ ref: string; name: string; meta: any } | null>(null);
  const [cert, setCert] = useState<CertificateOptions>(EMPTY_CERTIFICATE);
  const [report, setReport] = useState<VerifyReport | null>(null);
  const [newCertificate, setNewCertificate] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const [columnWidth, setColumnWidth] = useState(0);

  // Release object URLs for signature previews when leaving the page.
  const sigUrls = useRef<string[]>([]);
  sigUrls.current = signatures.map(s => s.url);
  useEffect(() => () => sigUrls.current.forEach(u => URL.revokeObjectURL(u)), []);
  useEffect(() => () => { void doc?.loadingTask.destroy(); }, [doc]);

  // Page width follows the column width.
  useLayoutEffect(() => {
    const el = column.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setColumnWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [step]);

  // ─── Upload ───────────────────────────────────────────────────────────────
  const choosePdf = async (f: File | undefined) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".pdf")) { toast.error("Please choose a PDF file"); return; }
    try {
      const d = await openPdf(f);
      if (d.numPages > 300) { toast.error("This PDF has more than 300 pages. Split it first."); await d.loadingTask.destroy(); return; }
      const sizes: { w: number; h: number }[] = [];
      for (let i = 1; i <= d.numPages; i++) {
        const vp = (await d.getPage(i)).getViewport({ scale: 1 }); // PDF points, page rotation applied
        sizes.push({ w: vp.width, h: vp.height });
      }
      // Upload in the background while the user places signatures.
      pdfRef.current = api.uploadFile(f).then(r => r.file_id);
      pdfRef.current.catch(() => { /* reported when signing */ });
      setFile(f); setDoc(d); setPages(sizes); setPlacements([]); setSelectedId(null); setCurrentPage(1);
      setStep("place");
    } catch {
      toast.error("This PDF couldn't be opened. It may be damaged or password-protected.");
    }
  };

  // ─── Placing ──────────────────────────────────────────────────────────────
  const pageScale = (page: number) => {
    const w = Math.min(columnWidth, MAX_PAGE_WIDTH);
    return pages[page - 1] ? w / pages[page - 1].w : 1;
  };

  const placeOn = (sig: SignatureAsset, page: number) => {
    const size = pages[page - 1];
    if (!size) return;
    const w = Math.min(DEFAULT_SIG_WIDTH, size.w * 0.45);
    const h = w / sig.aspect;
    // Bottom-right area is where signatures usually go.
    const p: Placement = { id: uid(), sigId: sig.id, page, w, h, rotation: 0, x: size.w - w - size.w * 0.1, y: size.h - h - size.h * 0.12 };
    setPlacements(prev => [...prev, p]);
    setSelectedId(p.id);
    document.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const addSignature = (sig: SignatureAsset) => {
    setSignatures(prev => [...prev, sig]);
    setMakerOpen(false);
    placeOn(sig, currentPage);
  };

  const update = useCallback((next: Placement) => setPlacements(prev => prev.map(p => (p.id === next.id ? next : p))), []);
  const remove = (id: string) => { setPlacements(prev => prev.filter(p => p.id !== id)); setSelectedId(null); };
  const selected = placements.find(p => p.id === selectedId) ?? null;

  const copyToAllPages = () => {
    if (!selected) return;
    const copies = pages.map((size, i) => i + 1).filter(n => n !== selected.page).map(n => {
      const size = pages[n - 1];
      const src = pages[selected.page - 1];
      // Same position relative to the page edges, so it lands in the same spot on any page size.
      return { ...selected, id: uid(), page: n, x: (selected.x / src.w) * size.w, y: (selected.y / src.h) * size.h };
    });
    setPlacements(prev => [...prev, ...copies]);
    toast.success(`Copied to ${copies.length} more page${copies.length !== 1 ? "s" : ""}`);
  };

  // Track the page most in view (for "add signature" placement).
  useEffect(() => {
    if (step !== "place") return;
    const io = new IntersectionObserver(entries => {
      const best = entries.filter(e => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (best) setCurrentPage(Number((best.target as HTMLElement).dataset.page));
    }, { threshold: [0.25, 0.5, 0.75] });
    document.querySelectorAll("[data-page]").forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [step, pages.length, columnWidth]);

  // ─── Sign ─────────────────────────────────────────────────────────────────
  const sign = async () => {
    if (placements.length === 0 && !cert.enabled) { toast.error("Place a signature, or sign with a certificate"); return; }
    const problem = certificateProblem(cert);
    if (problem) { toast.error(problem); return; }
    setStep("signing"); setError(null); setReport(null); setNewCertificate(null);
    try {
      let ref = await pdfRef.current!;
      let meta: any = null;
      // 1. Stamp the signature pictures.
      if (placements.length > 0) {
        const items = placements.map(p => ({
          signature: signatures.find(s => s.id === p.sigId)!.ref,
          page: p.page, x: p.x, y: p.y, width: p.w, height: p.h, rotation: p.rotation,
        }));
        const job = await runJob("sign-pdf", [ref], { items });
        ref = job.output_files[0];
        meta = job.result_metadata?.tool_specific;
      }
      // 2. Certificate signature over the stamped file, so the pictures are covered too.
      let signer: CertificateSignResult["signer"] | null = null;
      if (cert.enabled) {
        const res = await api.signWithCertificate({
          fileId: ref, mode: cert.mode, password: cert.password, certificate: cert.certificate ?? undefined,
          name: cert.name, email: cert.email, reason: cert.reason, location: cert.location, timestamp: cert.timestamp,
        });
        ref = res.file_id;
        signer = res.signer;
        if (res.certificate_p12) setNewCertificate(res.certificate_p12);
        // The password has done its job: don't keep it in memory.
        setCert(c => ({ ...c, password: "" }));
        api.verifySignatures(ref).then(setReport).catch(() => { /* report is optional */ });
      }
      const name = `${(file?.name ?? "document.pdf").replace(/\.pdf$/i, "")}_signed.pdf`;
      setOutput({ ref, name, meta: { ...meta, signer } });
      setStep("done");
    } catch (err: any) {
      // Wrong passwords etc. are fixable without losing the placed signatures.
      if (cert.enabled && /password|certificate|expired|valid yet/i.test(err?.message || "")) {
        toast.error(err.message);
        setStep("place");
        return;
      }
      setError(err?.message || "Signing failed");
      setStep("error");
    }
  };

  const saveCertificate = () => {
    if (!newCertificate) return;
    const bytes = Uint8Array.from(atob(newCertificate), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/x-pkcs12" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(cert.name || "my").trim().replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-certificate.p12`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const download = async () => {
    if (!output) return;
    try { await api.saveFile(output.ref, output.name); }
    catch (err: any) { toast.error(err instanceof ExpiredFileError ? "This file has expired. Please sign it again." : err?.message || "Download failed"); }
  };

  const startOver = () => {
    void doc?.loadingTask.destroy();
    setDoc(null); setFile(null); setPages([]); setPlacements([]); setSelectedId(null); setOutput(null); setError(null);
    setReport(null); setNewCertificate(null); setCert(c => ({ ...c, password: "", certificate: null }));
    pdfRef.current = null;
    setStep("upload");
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  const pageCssWidth = Math.min(columnWidth, MAX_PAGE_WIDTH);
  const sigFor = (id: string) => signatures.find(s => s.id === id)!;

  return (
    <div className="flex-1 bg-background">
      <div className="pointer-events-none fixed inset-0 opacity-60" style={GRID_BG} />
      <input ref={fileInput} type="file" accept=".pdf,application/pdf" className="hidden" onChange={e => { void choosePdf(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="relative pt-[64px]">
        <div className="max-w-6xl mx-auto px-5 lg:px-8 pb-24">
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

          {/* ─── Upload ─── */}
          {step === "upload" && (
            <div role="button" tabIndex={0} aria-label="Choose a PDF to sign"
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.current?.click(); } }}
              onClick={() => fileInput.current?.click()}
              onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); void choosePdf(e.dataTransfer.files?.[0]); }}
              className={`max-w-3xl mx-auto flex flex-col items-center justify-center gap-4 p-12 rounded-2xl border-2 border-dashed transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${drag ? "border-primary/60 bg-primary/[0.04]" : "border-border hover:border-foreground/[0.20] hover:bg-foreground/[0.015]"}`}>
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${drag ? `${ta.bg} ${ta.border}` : "bg-muted border-border"}`}><Upload size={22} className={drag ? ta.icon : "text-muted-foreground"} /></div>
              <div className="text-center">
                <p className="text-base font-semibold text-foreground mb-1">{drag ? "Release to open" : "Drop the PDF you want to sign"}</p>
                <p className="text-sm text-muted-foreground">or click to browse your computer</p>
              </div>
              <span className="text-xs text-muted-foreground px-2.5 py-1 rounded-full bg-muted" style={{ fontFamily: "var(--font-mono)" }}>.pdf</span>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70"><Lock size={10} /> Files are automatically deleted after 1 hour</div>
            </div>
          )}

          {/* ─── Place ─── */}
          {(step === "place" || step === "signing") && doc && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
              <div ref={column} className="min-w-0 space-y-6 order-2 lg:order-1 sm:pl-6">
                {pages.map((size, i) => {
                  const n = i + 1;
                  const scale = pageScale(n);
                  return (
                    <div key={n} data-page={n}>
                      {pageCssWidth > 0 && (
                        <PdfPage doc={doc} pageNumber={n} widthPts={size.w} heightPts={size.h} cssWidth={pageCssWidth} onPointerDownBlank={() => setSelectedId(null)}>
                          {placements.filter(p => p.page === n).map(p => (
                            <PlacedSignature key={p.id} p={p} url={sigFor(p.sigId).url} label={sigFor(p.sigId).label} scale={scale} pageW={size.w} pageH={size.h}
                              selected={p.id === selectedId} onSelect={() => setSelectedId(p.id)} onChange={update} onDelete={() => remove(p.id)} />
                          ))}
                        </PdfPage>
                      )}
                    </div>
                  );
                })}
              </div>

              <aside className="order-1 lg:order-2 lg:sticky lg:top-24 space-y-4">
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground" style={{ fontFamily: "var(--font-mono)" }}>Your signatures</span>
                    <span className="text-[11px] text-muted-foreground">page {currentPage} of {pages.length}</span>
                  </div>
                  <div className="p-3 space-y-2">
                    {signatures.map(s => (
                      <button key={s.id} type="button" onClick={() => placeOn(s, currentPage)} disabled={step !== "place"}
                        aria-label={`Add ${s.label} to page ${currentPage}`}
                        className="w-full h-16 rounded-lg border border-border bg-white hover:border-primary/50 flex items-center justify-center p-2 transition-colors">
                        <img src={s.url} alt="" className="max-h-full max-w-full object-contain" />
                      </button>
                    ))}
                    <Btn v={signatures.length ? "secondary" : "primary"} className="w-full justify-center" onClick={() => setMakerOpen(true)} disabled={step !== "place"}>
                      <Plus size={14} /> {signatures.length ? "New signature" : "Create your signature"}
                    </Btn>
                    {signatures.length > 0 && <p className="text-[11px] text-muted-foreground text-center">Click a signature to add it to the page in view</p>}
                  </div>
                </div>

                {selected && (
                  <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                    <p className="text-xs font-semibold text-foreground">Selected signature · page {selected.page}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <Btn v="secondary" sz="sm" className="justify-center" onClick={() => update({ ...selected, rotation: (selected.rotation + 90) % 360 })}><RotateCw size={13} /> Rotate</Btn>
                      <Btn v="danger" sz="sm" className="justify-center" onClick={() => remove(selected.id)}><Trash2 size={13} /> Remove</Btn>
                    </div>
                    {pages.length > 1 && <Btn v="secondary" sz="sm" className="w-full justify-center" onClick={copyToAllPages}><Copy size={13} /> Copy to all pages</Btn>}
                    <p className="text-[11px] text-muted-foreground leading-relaxed">Drag to move · corner to resize · top handle to rotate. Keyboard: arrows move, R rotates, Delete removes.</p>
                  </div>
                )}

                <CertificatePanel value={cert} onChange={setCert} disabled={step !== "place"} />

                <div className="rounded-xl border border-border bg-card p-3 space-y-3">
                  {!cert.enabled && (
                    <div className="flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
                      <Info size={12} className="flex-shrink-0 mt-0.5" />
                      <span>A signature picture alone doesn't prove who signed. Add a certificate above for that.</span>
                    </div>
                  )}
                  <Btn v="primary" className="w-full justify-center" onClick={sign} disabled={step !== "place" || (placements.length === 0 && !cert.enabled)}>
                    {step === "signing" ? <><Loader2 size={14} className="animate-spin" /> Signing…</> : <>Sign {placements.length > 0 ? `(${placements.length})` : ""} &amp; download</>}
                  </Btn>
                  <button type="button" onClick={startOver} disabled={step !== "place"} className="w-full text-xs text-muted-foreground hover:text-foreground">Use a different PDF</button>
                </div>
              </aside>
            </div>
          )}

          {/* ─── Done ─── */}
          {step === "done" && output && (
            <div className="max-w-2xl mx-auto space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 rounded-2xl bg-teal-500/[0.07] border border-teal-500/20">
                <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center flex-shrink-0"><CheckCircle2 size={18} className="text-teal-600 dark:text-teal-400" /></div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    Signed{placements.length > 0 ? ` — ${placements.length} signature${placements.length !== 1 ? "s" : ""} added` : ""}{output.meta?.signer ? `${placements.length > 0 ? " and" : " —"} certificate signature by ${output.meta.signer.name}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{output.name} · deleted in 60 min</p>
                </div>
                <Btn v="primary" sz="sm" onClick={download}><Download size={14} /> Download</Btn>
              </div>
              {newCertificate && (
                <div className="p-4 rounded-xl border border-primary/25 bg-primary/[0.05] space-y-3">
                  <p className="text-sm font-semibold text-foreground">Save your new certificate</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">Keep this file and its password to sign future documents as the same person (choose "I have one"). We don't keep a copy — if you lose it, you'll need a new certificate.</p>
                  <Btn v="secondary" sz="sm" onClick={saveCertificate}><Download size={13} /> Download certificate (.p12)</Btn>
                </div>
              )}
              {report && <SignatureReport report={report} />}
              {output.meta?.had_certificate_signatures && (
                <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] text-sm">
                  <AlertCircle size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-muted-foreground">This PDF already had certificate signatures. They're kept, but PDF readers will report that the document was changed after they were made.</p>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <Btn v="secondary" onClick={() => setStep("place")}>Back to editing</Btn>
                <Btn v="secondary" onClick={startOver}><RotateCcw size={13} /> Sign another PDF</Btn>
                <Btn v="ghost" onClick={() => onNav("home")}>All tools</Btn>
              </div>
            </div>
          )}

          {/* ─── Error ─── */}
          {step === "error" && (
            <div className="flex flex-col items-center py-16 gap-6 text-center">
              <div className="w-16 h-16 rounded-2xl bg-destructive/8 border border-destructive/20 flex items-center justify-center"><AlertCircle size={26} className="text-destructive" /></div>
              <div className="max-w-sm"><h2 className="text-lg font-semibold text-foreground mb-2">Something went wrong</h2><p className="text-sm text-muted-foreground leading-relaxed">{error}</p></div>
              <div className="flex gap-3">
                <Btn v="primary" onClick={() => setStep("place")}><RotateCcw size={13} /> Back to the document</Btn>
                <Btn v="secondary" onClick={startOver}>Use a different PDF</Btn>
              </div>
            </div>
          )}
        </div>
      </div>
      {makerOpen && <SignatureMaker onDone={addSignature} onClose={() => setMakerOpen(false)} />}
    </div>
  );
}
