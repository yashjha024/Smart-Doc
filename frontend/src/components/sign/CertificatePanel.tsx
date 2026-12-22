import { useRef, useState } from "react";
import { ShieldCheck, KeyRound, FilePlus2, ChevronDown, Info } from "lucide-react";

export interface CertificateOptions {
  enabled: boolean;
  mode: "upload" | "create";
  certificate: File | null;
  password: string;
  name: string;
  email: string;
  reason: string;
  location: string;
  timestamp: boolean;
}

export const EMPTY_CERTIFICATE: CertificateOptions = {
  enabled: false, mode: "create", certificate: null, password: "", name: "", email: "", reason: "", location: "", timestamp: false,
};

/** Returns a message if the options can't be used yet, else null. */
export function certificateProblem(o: CertificateOptions): string | null {
  if (!o.enabled) return null;
  if (o.mode === "upload") {
    if (!o.certificate) return "Choose your certificate file (.p12 or .pfx)";
    if (!o.password) return "Enter your certificate's password";
  } else {
    if (!o.name.trim()) return "Enter your name for the certificate";
    if (o.password.length < 6) return "Choose a password of at least 6 characters";
  }
  return null;
}

const input = "w-full px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/60 disabled:opacity-60";

export function CertificatePanel({ value, onChange, disabled }: { value: CertificateOptions; onChange: (v: CertificateOptions) => void; disabled?: boolean }) {
  const [more, setMore] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<CertificateOptions>) => onChange({ ...value, ...patch });

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <label className="flex items-start gap-3 p-3 cursor-pointer">
        <input type="checkbox" className="mt-1 accent-primary" checked={value.enabled} disabled={disabled} onChange={e => set({ enabled: e.target.checked })} />
        <span>
          <span className="text-sm font-semibold text-foreground flex items-center gap-1.5"><ShieldCheck size={14} className="text-teal-600 dark:text-teal-400" /> Also sign with a certificate</span>
          <span className="block text-[11px] text-muted-foreground leading-relaxed mt-0.5">Adds a SHA-256 digital signature. PDF readers then show who signed, and any later change breaks it.</span>
        </span>
      </label>

      {value.enabled && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted/60" role="radiogroup" aria-label="Certificate">
            {([["create", "New certificate", FilePlus2], ["upload", "I have one", KeyRound]] as const).map(([mode, label, Icon]) => (
              <button key={mode} type="button" role="radio" aria-checked={value.mode === mode} disabled={disabled}
                onClick={() => set({ mode, password: "" })}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors ${value.mode === mode ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          {value.mode === "upload" ? (
            <>
              <input ref={fileInput} type="file" accept=".p12,.pfx,application/x-pkcs12" className="hidden"
                onChange={e => { set({ certificate: e.target.files?.[0] ?? null }); e.target.value = ""; }} />
              <button type="button" onClick={() => fileInput.current?.click()} disabled={disabled}
                className="w-full px-3 py-2 rounded-lg border border-dashed border-border text-xs text-left text-muted-foreground hover:border-foreground/20 truncate">
                {value.certificate ? value.certificate.name : "Choose certificate file (.p12 / .pfx)"}
              </button>
              <div>
                <label htmlFor="cert-password" className="sr-only">Certificate password</label>
                <input id="cert-password" type="password" autoComplete="off" placeholder="Certificate password" value={value.password}
                  disabled={disabled} onChange={e => set({ password: e.target.value })} className={input} />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <label htmlFor="cert-name" className="sr-only">Your full name</label>
                <input id="cert-name" placeholder="Your full name" value={value.name} maxLength={100} disabled={disabled} onChange={e => set({ name: e.target.value })} className={input} />
                <label htmlFor="cert-email" className="sr-only">Email (optional)</label>
                <input id="cert-email" type="email" placeholder="Email (optional)" value={value.email} maxLength={120} disabled={disabled} onChange={e => set({ email: e.target.value })} className={input} />
                <label htmlFor="cert-new-password" className="sr-only">Password for your certificate file</label>
                <input id="cert-new-password" type="password" autoComplete="new-password" placeholder="Password for your certificate file" value={value.password}
                  disabled={disabled} onChange={e => set({ password: e.target.value })} className={input} />
              </div>
              <p className="flex gap-1.5 text-[11px] text-muted-foreground leading-relaxed">
                <Info size={11} className="flex-shrink-0 mt-0.5" />
                <span>We'll create a free personal certificate and give you the file to reuse. PDF readers will show "identity not verified", because no authority has checked it.</span>
              </p>
            </>
          )}

          <button type="button" onClick={() => setMore(m => !m)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-expanded={more}>
            <ChevronDown size={12} className={`transition-transform ${more ? "rotate-180" : ""}`} /> More options
          </button>
          {more && (
            <div className="space-y-2">
              <label htmlFor="cert-reason" className="sr-only">Reason</label>
              <input id="cert-reason" placeholder="Reason (e.g. I approve this document)" value={value.reason} maxLength={200} disabled={disabled} onChange={e => set({ reason: e.target.value })} className={input} />
              <label htmlFor="cert-location" className="sr-only">Location</label>
              <input id="cert-location" placeholder="Location (e.g. Bengaluru)" value={value.location} maxLength={200} disabled={disabled} onChange={e => set({ location: e.target.value })} className={input} />
              <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer">
                <input type="checkbox" className="mt-0.5 accent-primary" checked={value.timestamp} disabled={disabled} onChange={e => set({ timestamp: e.target.checked })} />
                <span>Add a trusted timestamp <span className="block text-[11px] text-muted-foreground">Proves when it was signed. Contacts a public timestamp server (DigiCert).</span></span>
              </label>
            </div>
          )}
          <p className="text-[11px] text-muted-foreground">Your certificate and password are used once to sign and are never stored.</p>
        </div>
      )}
    </div>
  );
}
