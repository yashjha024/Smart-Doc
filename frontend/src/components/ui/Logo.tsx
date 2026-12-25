import { Layers } from "lucide-react";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 select-none">
      <span className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center"><Layers size={17} strokeWidth={2.25} /></span>
      <span className="font-display text-lg text-foreground">FileCraft</span>
    </span>
  );
}
