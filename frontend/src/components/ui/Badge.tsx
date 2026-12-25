import React from "react";

export function Badge({ variant, children }: { variant: "beta" | "success"; children: React.ReactNode }) {
  const s = {
    beta: "bg-foreground/10 text-foreground",
    success: "bg-[#A8D5C9] text-teal-950 dark:bg-teal-900 dark:text-teal-50",
  };
  return <span className={`inline-block px-1.5 py-0.5 text-xs font-semibold leading-none rounded-sm ${s[variant]}`}>{children}</span>;
}
