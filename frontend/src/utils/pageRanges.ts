/** Page selections for Split PDF: text like "1-3, 5" and lists of page numbers. */

/** Parses the text into groups of pages, or returns a message explaining what's wrong. */
export function parseRanges(text: string, pageCount: number): { groups: number[][] } | { problem: string } {
  const parts = text.split(",").map(s => s.trim()).filter(Boolean);
  const groups: number[][] = [];
  for (const part of parts) {
    const m = part.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) return { problem: `"${part}" isn't a page or range. Try 1-3, 5` };
    const from = Number(m[1]), to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from) return { problem: `"${part}" isn't a valid range` };
    if (to > pageCount) return { problem: `This PDF has ${pageCount} page${pageCount === 1 ? "" : "s"}` };
    groups.push(Array.from({ length: to - from + 1 }, (_, i) => from + i));
  }
  return { groups };
}

/** [1,2,3,5] becomes "1-3, 5". */
export function formatPages(pages: Iterable<number>): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    out.push(from === sorted[i] ? `${from}` : `${from}-${sorted[i]}`);
  }
  return out.join(", ");
}
