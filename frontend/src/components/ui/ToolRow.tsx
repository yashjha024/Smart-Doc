import type { ToolDef } from "../../config/tools";
import { categoryOf } from "../../config/accents";
import { Badge } from "./Badge";

/** A tool as a line in a list: icon, name, and what it does. */
export function ToolRow({ tool, onClick, describe = true }: { tool: ToolDef; onClick: () => void; describe?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`w-full flex gap-3.5 px-3 rounded-md text-left hover:bg-foreground/[0.06] transition-colors ${describe ? "items-start py-3" : "items-center py-2.5"}`}>
      <tool.Icon size={20} className={`shrink-0 ${describe ? "mt-0.5" : ""} ${categoryOf(tool.category).icon}`} />
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-foreground">{tool.name}{tool.status === "beta" && <Badge variant="beta">Beta</Badge>}</span>
        {describe && <span className="block text-sm font-normal text-muted-foreground">{tool.description}</span>}
      </span>
    </button>
  );
}
