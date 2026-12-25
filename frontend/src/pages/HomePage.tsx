import { useState } from "react";
import { Search, X } from "lucide-react";
import { Btn } from "../components/ui/Btn";
import { StartSheet } from "../components/ui/StartSheet";
import { ToolRow } from "../components/ui/ToolRow";
import { CATEGORIES } from "../config/accents";
import { TOOLS, type ToolDef } from "../config/tools";
import { handOff } from "../lib/handoff";

// Each folder's tab sits further along than the one before, like files in a cabinet.
const TAB_OFFSET = ["ml-0", "ml-24 sm:ml-32", "ml-48 sm:ml-64"];

export function HomePage({ onSelect }: { onSelect: (t: ToolDef) => void }) {
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase();
  const found = TOOLS.filter(t => !words || `${t.name} ${t.description}`.toLowerCase().includes(words));

  return (
    <div className="flex-1 pt-[64px]">
      <section className="px-3 sm:px-5 lg:px-8">
        <div className="mat max-w-7xl mx-auto rounded-xl px-5 py-10 sm:p-12 lg:p-16 grid lg:grid-cols-[1fr_1.05fr] gap-10 lg:gap-16 items-center">
          <div>
            <h1 className="font-display text-[clamp(2.1rem,4.3vw,3.5rem)] leading-[1.05]"><span className="block">Put a file down.</span> <span className="block">Pick what to do with it.</span></h1>
            <p className="mt-6 text-lg leading-relaxed text-foreground/85 max-w-[42ch]">Compress, convert, sign, split and rename PDFs and images in your browser. No account, and files are deleted after an hour.</p>
          </div>
          <StartSheet onPick={(tool, files) => { handOff(files); onSelect(tool); }} />
        </div>
      </section>

      <section id="tools" className="px-5 lg:px-8 pt-16 pb-24 scroll-mt-16">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
            <h2 className="font-display text-3xl">All tools</h2>
            <div className="relative w-full sm:w-72">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input type="text" value={q} onChange={e => setQ(e.target.value)} aria-label="Find a tool" placeholder="Find a tool" className="w-full pl-10 pr-10 py-2.5 text-sm bg-card border border-foreground/60 pointer-coarse:min-h-11 pointer-coarse:text-base rounded-md placeholder:text-muted-foreground" />
              {q && <button onClick={() => setQ("")} aria-label="Clear search" className="tap absolute right-0 top-1/2 -translate-y-1/2 p-2 text-muted-foreground hover:text-foreground"><X size={16} /></button>}
            </div>
          </div>

          {found.length === 0 && (
            <div className="py-12">
              <p className="text-lg font-semibold mb-1">No tool matches “{q}”</p>
              <p className="text-muted-foreground mb-5">Try a file type, like PDF, or a task, like resize.</p>
              <Btn v="secondary" onClick={() => setQ("")}>Show all tools</Btn>
            </div>
          )}

          <div className="space-y-8">
            {CATEGORIES.map((c, i) => {
              const tools = found.filter(t => t.category === c.id);
              const ready = tools.filter(t => t.status !== "coming-soon");
              const soon = tools.filter(t => t.status === "coming-soon");
              if (tools.length === 0) return null;
              return (
                <section key={c.id} aria-labelledby={`folder-${c.id}`}>
                  <h3 id={`folder-${c.id}`} className={`w-24 sm:w-32 rounded-t-lg px-4 pt-2 pb-1.5 text-base font-semibold ${c.tab} ${words ? "" : TAB_OFFSET[i]}`}>{c.label}</h3>
                  <div className={`bg-card p-2 sm:p-4 rounded-b-lg ${words || i === 0 ? "rounded-tr-lg" : "rounded-t-lg"}`}>
                    <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-4">
                      {ready.map(t => <li key={t.id}><ToolRow tool={t} /></li>)}
                    </ul>
                    {soon.length > 0 && <p className="px-3 py-3 text-sm text-muted-foreground">Not ready yet: {soon.map(t => t.name).join(", ")}</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
