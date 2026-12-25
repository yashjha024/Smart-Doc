import { ArrowLeft } from "lucide-react";
import type { ToolDef } from "../../config/tools";
import type { AppRoute } from "../../types/navigation";
import { Badge } from "./Badge";

/** The heading of every tool: a way back, the name, and one line on what it does. */
export function ToolHeader({ tool, onNav, children }: { tool: ToolDef; onNav: (p: AppRoute) => void; children?: React.ReactNode }) {
  return (
    <header className="pt-7 pb-6">
      <button onClick={() => onNav("home")} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3">
        <ArrowLeft size={14} /> All tools
      </button>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-display text-3xl sm:text-4xl text-foreground">{tool.name}</h1>
        {tool.status === "beta" && <Badge variant="beta">Beta</Badge>}
        <p className="text-foreground/80 max-w-2xl">{children ?? tool.longDescription}</p>
      </div>
    </header>
  );
}
