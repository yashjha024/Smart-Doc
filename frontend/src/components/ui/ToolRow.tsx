import type { ToolDef } from "../../config/tools";
import { categoryOf } from "../../config/accents";
import { Badge } from "./Badge";
import { RouteLink } from "./RouteLink";

/** A tool as a line in a list. A link to it, or a button when `onClick` does more than open it. */
export function ToolRow({ tool, onClick, describe = true }: { tool: ToolDef; onClick?: () => void; describe?: boolean }) {
  const cls = `w-full flex gap-3.5 px-3 rounded-md text-left hover:bg-foreground/[0.06] transition-colors ${describe ? "items-start py-3" : "items-center py-2.5 pointer-coarse:py-3"}`;
  const content = (
    <>
      <tool.Icon size={20} className={`shrink-0 ${describe ? "mt-0.5" : ""} ${categoryOf(tool.category).icon}`} />
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold text-foreground">{tool.name}{tool.status === "beta" && <Badge variant="beta">Beta</Badge>}</span>
        {describe && <span className="block text-sm font-normal text-muted-foreground">{tool.description}</span>}
      </span>
    </>
  );
  return onClick ? <button type="button" onClick={onClick} className={cls}>{content}</button> : <RouteLink to={`workspace/${tool.id}`} className={cls}>{content}</RouteLink>;
}
