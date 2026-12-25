import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ToolDef } from "../config/tools";
import { Btn } from "../components/ui/Btn";
import { ToolHeader } from "../components/ui/ToolHeader";
import { DropArea } from "../components/workspace/DropArea";
import { SignatureReport } from "../components/sign/SignatureReport";
import { useHandedOff } from "../lib/handoff";
import { api, type VerifyReport } from "../services/api";
import type { AppRoute } from "../types/navigation";

export function VerifyPdfPage({ tool, onNav }: { tool: ToolDef; onNav: (p: AppRoute) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ name: string; report: VerifyReport } | null>(null);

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

  useHandedOff(files => void check(files[0]));

  return (
    <div className="flex-1 bg-background pt-[64px]">
      <div className="max-w-6xl mx-auto px-5 lg:px-8 pb-20">
        <ToolHeader tool={tool} onNav={onNav} />
        {result ? (
          <div className="max-w-2xl space-y-5">
            <p className="text-sm font-medium text-foreground truncate">{result.name}</p>
            <SignatureReport report={result.report} />
            <Btn v="secondary" onClick={() => setResult(null)}>Check another PDF</Btn>
          </div>
        ) : busy ? (
          <p className="min-h-[56vh] flex items-center justify-center gap-2 text-foreground/75" role="status"><Loader2 size={18} className="animate-spin text-link" /> Checking signatures…</p>
        ) : <DropArea accepts=".pdf" title="Drop a signed PDF here" multiple={false} onFiles={f => void check(f[0])} />}
      </div>
    </div>
  );
}
