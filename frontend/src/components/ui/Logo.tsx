/** An F cut from paper, its corner folded over, on the cutting mat.
 *  Same drawing as public/favicon.svg and public/apple-touch-icon.png: change them together. */
export function Logo() {
  return (
    <span className="flex items-center gap-2.5 select-none">
      <svg width="32" height="32" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
        <rect width="64" height="64" rx="14" fill="#0F4A42" />
        <path fill="#fff" d="M19 12h17l12 12H31v6h13v11H31v11H19z" />
        <path fill="#F0853A" d="M36 12v12h12z" />
      </svg>
      <span className="font-display text-lg text-foreground">FileCraft</span>
    </span>
  );
}
