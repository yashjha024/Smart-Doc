import { useEffect, useState } from "react";
import { CATEGORIES } from "../../config/accents";
import { TOOLS } from "../../config/tools";
import { Logo } from "./Logo";
import { RouteLink } from "./RouteLink";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api";

/** Pings the backend so the status dot reflects reality. */
function useServerStatus() {
  const [status, setStatus] = useState<"checking" | "up" | "down">("checking");
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
        if (!cancelled) setStatus(res.ok ? "up" : "down");
      } catch {
        if (!cancelled) setStatus("down");
      }
    };
    void check();
    const id = setInterval(check, 60_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);
  return status;
}

export function Footer() {
  const status = useServerStatus();
  const heading = "text-sm font-semibold text-foreground mb-3";
  const link = "inline-block pointer-coarse:py-2.5 text-sm text-foreground/75 hover:text-foreground hover:underline underline-offset-4 text-left";

  return (
    <footer className="mt-auto border-t border-border">
      <div className="max-w-7xl mx-auto px-5 lg:px-8 py-12">
        <div className="grid grid-cols-2 md:grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-x-8 gap-y-10">
          <div className="col-span-2 md:col-span-1">
            <Logo />
            <p className="text-sm text-foreground/75 mt-4 max-w-[30ch]">Tools for PDFs, images and other files. No account needed.</p>
          </div>
          {CATEGORIES.map(c => (
            <div key={c.id}>
              <p className={heading}>{c.label}</p>
              <ul className="space-y-2 pointer-coarse:space-y-0">{TOOLS.filter(t => t.category === c.id && t.status !== "coming-soon").map(t => <li key={t.id}><RouteLink to={`workspace/${t.id}`} className={link}>{t.name}</RouteLink></li>)}</ul>
            </div>
          ))}
          <div>
            <p className={heading}>FileCraft</p>
            <ul className="space-y-2 pointer-coarse:space-y-0">
              {([["features", "Features"], ["pricing", "Pricing"], ["blog", "Guides"]] as const).map(([route, label]) => (
                <li key={route}><RouteLink to={route} className={link}>{label}</RouteLink></li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-12 flex flex-col sm:flex-row justify-between gap-2 text-sm text-foreground/75">
          <p>© {new Date().getFullYear()} FileCraft. Files are deleted after 60 minutes.</p>
          <p role="status" className="flex items-center gap-2">
            <span aria-hidden="true" className={`w-2 h-2 rounded-full ${status === "up" ? "bg-teal-600 dark:bg-teal-400" : status === "down" ? "bg-destructive" : "bg-foreground/30"}`} />
            {status === "up" ? "All systems running" : status === "down" ? "The server is offline, so tools won't work right now" : "Checking the server"}
          </p>
        </div>
      </div>
    </footer>
  );
}
