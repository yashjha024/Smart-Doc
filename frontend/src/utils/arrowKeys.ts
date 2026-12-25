import type { KeyboardEvent } from "react";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Arrow keys for a row of tabs or radio buttons: moves to the next one and chooses it. */
export function onArrowKeys(e: KeyboardEvent<HTMLElement>) {
  const step = STEP[e.key];
  if (!step) return;
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled), [role="radio"]:not(:disabled)'));
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = items[(at + step + items.length) % items.length];
  next.focus();
  next.click();
}
