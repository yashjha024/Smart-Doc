import { useRef, useState } from "react";
import { Check } from "lucide-react";
import type { ToolDef } from "../../config/tools";
import type { ToolJob, ToolFile } from "../../hooks/useToolJob";
import { plural } from "../../utils/fileTypes";
import { formatPages, parseRanges } from "../../utils/pageRanges";
import { Bench } from "./Bench";
import { Filmstrip, activeFile } from "./Filmstrip";
import { Choices, inputClass } from "./OptionFields";
import { Cover, PageThumb, usePdf } from "./previews";

const MODES = [
  { value: "extract", label: "One PDF", hint: "Pages together" },
  { value: "each", label: "A PDF per page", hint: "In a ZIP" },
  { value: "split", label: "A PDF per range", hint: "In a ZIP" },
];

export function SplitView({ tool, job }: { tool: ToolDef; job: ToolJob }) {
  const [mode, setMode] = useState("extract");
  const [activeId, setActiveId] = useState<string | null>(null);
  // The typed ranges are the one source of truth; clicking pages rewrites them.
  const [ranges, setRanges] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const lastClicked = useRef<number | null>(null);
  const active = activeFile(job, activeId);
  const { doc, failed } = usePdf(active.file);
  const editing = job.phase === "edit";
  if (doc && counts[active.id] !== doc.numPages) setCounts(prev => ({ ...prev, [active.id]: doc.numPages }));

  const groupsOf = (f: ToolFile) => parseRanges(ranges[f.id] ?? "", counts[f.id] ?? Infinity);
  const text = ranges[active.id] ?? "";
  const parsed = groupsOf(active);
  const chosen = new Set("groups" in parsed ? parsed.groups.flat() : []);
  const setText = (t: string) => setRanges(prev => ({ ...prev, [active.id]: t }));

  const click = (page: number, shift: boolean) => {
    const next = new Set(chosen);
    if (shift && lastClicked.current) {
      const [a, b] = [Math.min(lastClicked.current, page), Math.max(lastClicked.current, page)];
      for (let p = a; p <= b; p++) next.add(p);
    } else if (next.has(page)) next.delete(page);
    else next.add(page);
    lastClicked.current = page;
    setText(formatPages(next));
  };

  const several = job.files.length > 1;
  const problem = (() => {
    for (const f of job.ready) {
      const g = groupsOf(f);
      if ("problem" in g) return several ? `${f.name}: ${g.problem}` : g.problem;
      if (g.groups.length === 0) return several ? `Choose pages in ${f.name}` : "Click the pages you want to keep";
    }
    return null;
  })();
  const total = job.ready.reduce((n, f) => { const g = groupsOf(f); return n + ("groups" in g ? (mode === "split" ? g.groups.length : g.groups.flat().length) : 0); }, 0);

  return (
    <Bench tool={tool} job={job} problem={problem}
      action={total === 0 ? "Split" : mode === "extract" ? `Save ${plural(total, "page")}` : `Split into ${plural(total, "PDF")}`}
      configFor={f => {
        const g = f ? groupsOf(f) : null;
        const groups = g && "groups" in g ? g.groups : [];
        return { mode: mode === "extract" ? "extract" : "split", ranges: mode === "each" ? groups.flat().map(String) : groups.map(formatPages) };
      }}
      settings={
        <>
          <div>
            <label htmlFor="pages" className="block text-sm font-semibold text-foreground mb-1.5">Pages{several && <span className="font-normal text-foreground/70"> in this file</span>}</label>
            <input id="pages" value={text} onChange={e => setText(e.target.value)} disabled={!editing} placeholder="1-3, 5" className={inputClass} style={{ fontFamily: "var(--font-mono)" }} />
          </div>
          <Choices label="Save as" name="mode" choices={MODES} value={mode} onChange={setMode} disabled={!editing} />
        </>
      }>
      <div className="flex items-center justify-between gap-4 mb-4 text-sm">
        <p className="text-foreground truncate"><span className="font-medium">{active.name}</span>{doc && <span className="text-foreground/70"> · {chosen.size} of {plural(doc.numPages, "page")} chosen</span>}</p>
        {editing && doc && (
          <div className="flex gap-3 shrink-0">
            <button onClick={() => setText(doc.numPages === 1 ? "1" : `1-${doc.numPages}`)} className="text-sm text-primary hover:underline underline-offset-4">All</button>
            <button onClick={() => setText("")} className="text-sm text-primary hover:underline underline-offset-4">None</button>
          </div>
        )}
      </div>
      {failed && <Cover file={active.file} className="h-64" />}
      {doc && (
        <ul className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 gap-3 max-h-[62vh] overflow-y-auto p-1 -m-1">
          {Array.from({ length: doc.numPages }, (_, i) => i + 1).map(page => {
            const on = chosen.has(page);
            return (
              <li key={page}>
                <button onClick={e => click(page, e.shiftKey)} disabled={!editing} aria-pressed={on} aria-label={`Page ${page}`}
                  className={`relative w-full rounded-lg p-2 border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${on ? "border-primary bg-primary/[0.08]" : "border-transparent hover:border-foreground/20"}`}>
                  <PageThumb doc={doc} page={page} className={`w-full aspect-[3/4] transition-opacity ${on || chosen.size === 0 ? "" : "opacity-45"}`} />
                  <span className="block text-center text-xs mt-1.5 text-foreground/75" style={{ fontFamily: "var(--font-mono)" }}>{page}</span>
                  {on && <span className="absolute right-1.5 top-1.5 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center"><Check size={12} strokeWidth={3} /></span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {active.error && <p className="text-sm text-destructive mt-3">{active.error}</p>}
      <Filmstrip job={job} activeId={active.id} onSelect={id => { setActiveId(id); lastClicked.current = null; }} />
    </Bench>
  );
}
