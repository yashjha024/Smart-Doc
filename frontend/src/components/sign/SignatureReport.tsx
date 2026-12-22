import { ShieldCheck, ShieldAlert, ShieldX, FileQuestion } from "lucide-react";
import type { SignatureCheck, VerifyReport } from "../../services/api";

const STYLE = {
  valid: { Icon: ShieldCheck, box: "border-teal-500/25 bg-teal-500/[0.06]", icon: "text-teal-600 dark:text-teal-400", label: "Valid" },
  changed: { Icon: ShieldAlert, box: "border-amber-500/25 bg-amber-500/[0.06]", icon: "text-amber-600 dark:text-amber-400", label: "Changed after signing" },
  broken: { Icon: ShieldX, box: "border-destructive/25 bg-destructive/[0.06]", icon: "text-destructive", label: "Broken" },
  error: { Icon: ShieldX, box: "border-destructive/25 bg-destructive/[0.06]", icon: "text-destructive", label: "Couldn't check" },
};

function formatDate(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function Row({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-3 text-xs">
      <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-foreground break-words min-w-0">{value}</dd>
    </div>
  );
}

export function SignatureCard({ sig }: { sig: SignatureCheck }) {
  const s = STYLE[sig.status] ?? STYLE.error;
  const signer = [sig.signer?.name, sig.signer?.email && `<${sig.signer.email}>`].filter(Boolean).join(" ");
  return (
    <div className={`rounded-xl border p-4 ${s.box}`}>
      <div className="flex items-start gap-3 mb-3">
        <s.Icon size={20} className={`${s.icon} flex-shrink-0 mt-0.5`} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{s.label}{signer ? ` · ${sig.signer?.name}` : ""}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{sig.summary}</p>
        </div>
      </div>
      {sig.status !== "error" && (
        <dl className="space-y-1.5 pl-8">
          <Row label="Signed by" value={signer} />
          <Row label="Signed on" value={formatDate(sig.signed_at) && `${formatDate(sig.signed_at)}${sig.timestamped ? " (trusted timestamp)" : " (signer's clock)"}`} />
          <Row label="Identity" value={sig.identity} />
          <Row label="Hash" value={sig.hash_algorithm} />
          <Row label="Reason" value={sig.reason} />
          <Row label="Location" value={sig.location} />
          <Row label="Certificate" value={sig.issuer && `Issued by ${sig.issuer}${sig.certificate_valid_until ? `, valid until ${sig.certificate_valid_until}` : ""}`} />
        </dl>
      )}
    </div>
  );
}

export function SignatureReport({ report }: { report: VerifyReport }) {
  if (report.signature_count === 0) {
    return (
      <div className="flex items-start gap-3 p-4 rounded-xl border border-border bg-card">
        <FileQuestion size={20} className="text-muted-foreground flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-foreground">No certificate signatures</p>
          <p className="text-xs text-muted-foreground mt-0.5">This PDF may still contain a picture of a signature, but nothing that proves who signed it or that it hasn't changed.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{report.summary}</p>
      {report.signatures.map(s => <SignatureCard key={s.field} sig={s} />)}
    </div>
  );
}
