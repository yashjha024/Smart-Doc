import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, Sun, Moon } from "lucide-react";
import { Logo } from "./Logo";
import type { AppRoute } from "../../types/navigation";

const LINKS: [AppRoute, string][] = [["home", "Tools"], ["features", "Features"], ["pricing", "Pricing"], ["blog", "Guides"]];

export function Navbar({ route, onNavigate, isDark, toggleTheme }: { route: AppRoute; onNavigate: (p: AppRoute) => void; isDark: boolean; toggleTheme: () => void }) {
  const [open, setOpen] = useState(false);
  const isActive = (p: AppRoute) => route === p || route.startsWith(`${p}/`) || (p === "home" && route.startsWith("workspace/"));
  const links = (className: string) => LINKS.map(([p, label]) => (
    <button key={p} onClick={() => { onNavigate(p); setOpen(false); }} aria-current={isActive(p) ? "page" : undefined}
      className={`${className} text-sm rounded-md transition-colors ${isActive(p) ? "font-semibold text-foreground bg-foreground/[0.08]" : "font-medium text-foreground/75 hover:text-foreground"}`}>
      {label}
    </button>
  ));
  const iconButton = "w-10 h-10 rounded-md flex items-center justify-center text-foreground/75 hover:text-foreground hover:bg-foreground/[0.06] transition-colors";

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-background">
      <div className="max-w-7xl mx-auto px-5 lg:px-8 h-[64px] flex items-center justify-between gap-6">
        <button onClick={() => { onNavigate("home"); setOpen(false); }} aria-label="FileCraft home" className="rounded-md"><Logo /></button>
        <div className="flex items-center gap-1">
          <nav aria-label="Main" className="hidden md:flex items-center gap-1 mr-2">{links("px-3.5 py-2")}</nav>
          <button onClick={toggleTheme} className={iconButton} aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}>
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button onClick={() => setOpen(o => !o)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} className={`md:hidden ${iconButton}`}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav aria-label="Main" initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} transition={{ duration: 0.16 }} className="md:hidden overflow-hidden border-b border-border">
            <div className="px-3 pb-4 grid gap-1">{links("text-left px-3 py-3")}</div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
