import { useRef, useState } from "react";
import { inputClass } from "../workspace/OptionFields";
import { onArrowKeys } from "../../utils/arrowKeys";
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

/** A text field with its label above it. */
function Field({ id, label, hint, ...input }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-foreground mb-1">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={inputClass} {...input} />
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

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
          <span className="block text-xs text-muted-foreground leading-relaxed mt-0.5">Adds a SHA-256 digital signature. PDF readers then show who signed, and any later change breaks it.</span>
        </span>
      </label>

      {value.enabled && (
        <div className="px-3 pb-3 space-y-3 border-t border-border pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-muted/60" role="radiogroup" aria-label="Certificate" onKeyDown={onArrowKeys}>
            {([["create", "New certificate", FilePlus2], ["upload", "I have one", KeyRound]] as const).map(([mode, label, Icon]) => (
              <button key={mode} type="button" role="radio" aria-checked={value.mode === mode} tabIndex={value.mode === mode ? 0 : -1} disabled={disabled}
                onClick={() => set({ mode, password: "" })}
                className={`flex items-center justify-center gap-1.5 py-1.5 pointer-coarse:min-h-11 rounded-md text-xs font-medium transition-colors ${value.mode === mode ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>

          {value.mode === "upload" ? (
            <>
              <input ref={fileInput} type="file" accept=".p12,.pfx,application/x-pkcs12" className="hidden"
                onChange={e => { set({ certificate: e.target.files?.[0] ?? null }); e.target.value = ""; }} />
              <button type="button" onClick={() => fileInput.current?.click()} disabled={disabled}
                className="w-full px-3 py-2 rounded-lg border border-dashed border-foreground/60 pointer-coarse:min-h-11 text-sm text-left text-muted-foreground hover:border-foreground/20 truncate">
                {value.certificate ? value.certificate.name : "Choose certificate file (.p12 / .pfx)"}
              </button>
              <div>
                <Field id="cert-password" label="Certificate password" type="password" autoComplete="off" value={value.password}
                  disabled={disabled} onChange={e => set({ password: e.target.value })} />
              </div>
            </>
          ) : (
            <>
              <div className="space-y-3">
                <Field id="cert-name" label="Your full name" value={value.name} maxLength={100} disabled={disabled} onChange={e => set({ name: e.target.value })} />
                <Field id="cert-email" label="Email (optional)" type="email" value={value.email} maxLength={120} disabled={disabled} onChange={e => set({ email: e.target.value })} />
                <Field id="cert-new-password" label="Password for your certificate file" hint="At least 6 characters. You need it to use the certificate again." type="password" autoComplete="new-password" value={value.password}
                  disabled={disabled} onChange={e => set({ password: e.target.value })} />
              </div>
              <p className="flex gap-1.5 text-xs text-muted-foreground leading-relaxed">
                <Info size={11} className="flex-shrink-0 mt-0.5" />
                <span>We'll create a free personal certificate and give you the file to reuse. PDF readers will show "identity not verified", because no authority has checked it.</span>
              </p>
            </>
          )}

          <button type="button" onClick={() => setMore(m => !m)} className="tap gap-1 text-sm text-muted-foreground hover:text-foreground" aria-expanded={more}>
            <ChevronDown size={12} className={`transition-transform ${more ? "rotate-180" : ""}`} /> More options
          </button>
          {more && (
            <div className="space-y-3">
              <Field id="cert-reason" label="Reason (optional)" placeholder="I approve this document" value={value.reason} maxLength={200} disabled={disabled} onChange={e => set({ reason: e.target.value })} />
              <Field id="cert-location" label="Location (optional)" placeholder="Bengaluru" value={value.location} maxLength={200} disabled={disabled} onChange={e => set({ location: e.target.value })} />
              <label className="flex items-start gap-2 text-xs text-foreground cursor-pointer">
                <input type="checkbox" className="mt-0.5 accent-primary" checked={value.timestamp} disabled={disabled} onChange={e => set({ timestamp: e.target.checked })} />
                <span>Add a trusted timestamp <span className="block text-xs text-muted-foreground">Proves when it was signed. Contacts a public timestamp server (DigiCert).</span></span>
              </label>
            </div>
          )}
          <p className="text-xs text-muted-foreground">Your certificate and password are used once to sign and are never stored.</p>
        </div>
      )}
    </div>
  );
}
