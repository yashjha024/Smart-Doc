/** Sizes shown on screen must match what the server makes, so this mirrors
 *  backend/app/services/handlers/image_resize.py and image_crop.py. */

/** Python's round(): halves go to the even neighbour. */
export function pyRound(n: number): number {
  const floor = Math.floor(n);
  const diff = n - floor;
  if (diff !== 0.5) return Math.round(n);
  return floor % 2 === 0 ? floor : floor + 1;
}

export interface Size { w: number; h: number }
export interface Box { x: number; y: number; width: number; height: number }

export function resizedSize(from: Size, config: { mode?: string; percent?: number; width?: number | ""; height?: number | "" }): Size | null {
  const at = (n: number) => Math.max(1, pyRound(n));
  if ((config.mode ?? "percent") === "percent") {
    const p = config.percent ?? 50;
    return { w: at(from.w * p / 100), h: at(from.h * p / 100) };
  }
  const w = Number(config.width) || 0, h = Number(config.height) || 0;
  if (w < 1 && h < 1) return null;
  if (config.mode === "exact" && w && h) return { w, h };
  const scale = Math.min(w ? w / from.w : Infinity, h ? h / from.h : Infinity);
  return { w: at(from.w * scale), h: at(from.h * scale) };
}

export function croppedSize(from: Size, box: Box): Size {
  const span = (start: number, length: number, total: number) => {
    const a = Math.min(Math.max(pyRound(start * total), 0), total - 1);
    return Math.min(Math.max(pyRound((start + length) * total), a + 1), total) - a;
  };
  return { w: span(box.x, box.width, from.w), h: span(box.y, box.height, from.h) };
}
