/** Lower-case extensions a tool takes, or null for any file. */
export function acceptedExtensions(accepts: string): string[] | null {
  return accepts === "*" ? null : accepts.split(",").map(s => s.trim().toLowerCase());
}

const NAMES: Record<string, string> = {
  ".pdf": "PDF", ".jpg": "JPG", ".jpeg": "JPG", ".png": "PNG", ".webp": "WebP", ".gif": "GIF", ".bmp": "BMP",
  ".tif": "TIFF", ".tiff": "TIFF", ".zip": "ZIP", ".tar": "TAR", ".tgz": "TAR", ".gz": "TAR", ".bz2": "TAR",
};

/** ".jpg,.jpeg,.png" becomes "JPG or PNG". */
export function describeAccepts(accepts: string): string {
  const exts = acceptedExtensions(accepts);
  if (!exts) return "any file";
  const names = [...new Set(exts.map(e => NAMES[e] ?? e.slice(1).toUpperCase()))];
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

export const extensionOf = (name: string) => (name.includes(".") ? name.split(".").pop()!.toLowerCase() : "");
export const isPdf = (name: string) => extensionOf(name) === "pdf";
export const isImage = (name: string) => ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff"].includes(extensionOf(name));

/** "photo.jpeg" is shown as JPG, "scan.tif" as TIFF. */
export const formatName = (name: string) => NAMES[`.${extensionOf(name)}`] ?? (extensionOf(name).toUpperCase() || "File");

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
