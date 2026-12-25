import React from "react";
import type { AppRoute } from "../../types/navigation";
import { RouteLink } from "./RouteLink";

export function Btn({ v = "primary", sz = "md", onClick, disabled, to, children, className = "" }: { v?: "primary" | "secondary" | "ghost" | "danger"; sz?: "sm" | "md" | "lg"; onClick?: () => void; disabled?: boolean; /** Goes to a page: renders a link. */ to?: AppRoute; children: React.ReactNode; className?: string }) {
  const base = "inline-flex items-center gap-2 font-semibold rounded-md transition-colors cursor-pointer pointer-coarse:min-h-11 disabled:opacity-45 disabled:cursor-not-allowed select-none";
  const vs = {
    primary: "bg-primary text-primary-foreground hover:bg-[#FF9A52] active:bg-[#DB7229]",
    secondary: "bg-card text-foreground border border-foreground/25 hover:border-foreground/60",
    ghost: "text-foreground/75 hover:text-foreground hover:bg-foreground/[0.06]",
    danger: "text-destructive border border-destructive/40 hover:bg-destructive/10",
  };
  const szs = { sm: "px-3 py-1.5 text-sm", md: "px-4 py-2.5 text-sm", lg: "px-5 py-3 text-base" };
  const cls = `${base} ${vs[v]} ${szs[sz]} ${className}`;
  if (to) return <RouteLink to={to} onClick={onClick} className={cls}>{children}</RouteLink>;
  return <button onClick={onClick} disabled={disabled} className={cls}>{children}</button>;
}
