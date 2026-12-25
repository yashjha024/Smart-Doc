import {
  FileText, Image, Archive, FilePlus, Scissors, Edit, FileOutput, Minimize2, Tag,
  Search, RefreshCw, Gauge, Folder, Crop, Images, Signature, ShieldCheck
} from "lucide-react";

export type ToolAccent = "amber" | "blue" | "teal";
export type ToolStatus = "available" | "beta" | "coming-soon";

export interface ToolOptionDef {
  id: string;
  label: string;
  type: "radio" | "slider" | "select" | "text" | "number";
  choices?: { value: string; label: string; hint?: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Use "" for an optional field that starts empty. */
  defaultValue: string | number;
  placeholder?: string;
  /** Only show (and send) this option when another option has one of these values. */
  showIf?: { option: string; values: string[] };
}

export interface ToolDef {
  id: string; 
  name: string; 
  description: string; 
  longDescription: string;
  category: "pdf" | "image" | "file";
  Icon: React.ComponentType<{ size?: number; className?: string }>;
  accent: ToolAccent; 
  accepts: string; 
  popular?: boolean;
  status: ToolStatus;
  options: ToolOptionDef[];
  /** All files go into one job (merge, zip, images → PDF) instead of one job per file. */
  combinesFiles?: boolean;
  /** Upload order matters, so show move up/down controls. */
  orderMatters?: boolean;
}

export const TOOLS: ToolDef[] = [
  { id: "compress-pdf", name: "Compress PDF", description: "Shrink PDFs up to 90% while keeping quality", longDescription: "Makes the pictures inside a PDF smaller. Text stays sharp.", category: "pdf", Icon: Minimize2, accent: "amber", accepts: ".pdf", popular: true, status: "available", options: [{ id: "mode", label: "How much to compress?", type: "radio", choices: [{ value: "low", label: "Light", hint: "Best quality" }, { value: "medium", label: "Balanced", hint: "Recommended" }, { value: "high", label: "Maximum", hint: "Smallest size" }], defaultValue: "medium" }] },
  { id: "pdf-to-word", name: "PDF to Word", description: "Convert any PDF to an editable Word document", longDescription: "Turns a PDF into a Word file you can edit. It needs real text, so scans come out as pictures.", category: "pdf", Icon: FileOutput, accent: "amber", accepts: ".pdf", status: "beta", options: [] },
  { id: "image-to-pdf", name: "Image to PDF", description: "Turn photos and scans into one PDF", longDescription: "Puts your pictures in one PDF, one per page, in the order you set.", category: "pdf", Icon: Images, accent: "amber", accepts: ".jpg,.jpeg,.png,.webp,.bmp,.gif,.tif,.tiff", status: "available", combinesFiles: true, orderMatters: true, options: [{ id: "page_size", label: "Page size", type: "radio", choices: [{ value: "fit", label: "Fit to image", hint: "No borders" }, { value: "a4", label: "A4", hint: "Ready to print" }], defaultValue: "fit" }] },
  { id: "pdf-to-jpg", name: "PDF to JPG", description: "Turn every page into a high-quality image", longDescription: "Saves every page as a picture. PDFs with more than one page come back as a ZIP.", category: "pdf", Icon: Image, accent: "amber", accepts: ".pdf", popular: true, status: "available", options: [{ id: "format", label: "Save as", type: "radio", choices: [{ value: "jpg", label: "JPG", hint: "Great for sharing" }, { value: "png", label: "PNG", hint: "Sharpest text" }, { value: "webp", label: "WebP", hint: "Best balance" }], defaultValue: "jpg" }, { id: "dpi", label: "Resolution", type: "slider", min: 72, max: 300, step: 12, unit: " dpi", defaultValue: 150 }] },
  { id: "merge-pdf", name: "Merge PDF", description: "Combine multiple PDFs into one document", longDescription: "Joins PDFs into one file, in the order you set.", category: "pdf", Icon: FilePlus, accent: "amber", accepts: ".pdf", status: "available", options: [], combinesFiles: true, orderMatters: true },
  { id: "split-pdf", name: "Split PDF", description: "Divide a PDF into pages or sections", longDescription: "Click the pages you want to keep, together or as separate PDFs.", category: "pdf", Icon: Scissors, accent: "amber", accepts: ".pdf", status: "available", options: [] },
  { id: "sign-pdf", name: "Sign PDF", description: "Add your signature to any PDF", longDescription: "Upload, draw or type a signature and put it where it belongs. Add a certificate to show who signed and that nothing changed since.", category: "pdf", Icon: Signature, accent: "amber", accepts: ".pdf", popular: true, status: "available", options: [] },
  { id: "verify-pdf", name: "Verify Signature", description: "Check who signed a PDF and if it changed", longDescription: "Shows who signed a PDF, when, and whether it changed since.", category: "pdf", Icon: ShieldCheck, accent: "amber", accepts: ".pdf", status: "available", options: [] },
  { id: "edit-pdf", name: "Edit PDF", description: "Add text, signatures, and highlights", longDescription: "Edit your PDF right in the browser — add notes, signatures, or highlights.", category: "pdf", Icon: Edit, accent: "amber", accepts: ".pdf", status: "coming-soon", options: [] },
  { id: "word-to-pdf", name: "Word to PDF", description: "Save any Word file as a PDF", longDescription: "Convert DOC or DOCX to a clean, shareable PDF.", category: "pdf", Icon: FileText, accent: "amber", accepts: ".doc,.docx,.odt,.rtf", status: "coming-soon", options: [] },
  { id: "ocr-pdf", name: "Make PDF Searchable", description: "Turn scanned PDFs into searchable text", longDescription: "If your PDF is a scan, we can read the text so you can search and copy it.", category: "pdf", Icon: Search, accent: "amber", accepts: ".pdf", status: "coming-soon", options: [] },
  { id: "image-compress", name: "Compress Image", description: "Make images smaller without losing quality", longDescription: "Makes pictures smaller in the same format. Compare the result before you download it.", category: "image", Icon: Minimize2, accent: "blue", accepts: ".jpg,.jpeg,.png,.webp", popular: true, status: "available", options: [{ id: "quality", label: "Quality", type: "slider", min: 10, max: 100, step: 5, unit: "%", defaultValue: 80 }] },
  { id: "image-convert", name: "Convert Image", description: "Change format — JPG, PNG, WebP, and more", longDescription: "Saves pictures in another format.", category: "image", Icon: RefreshCw, accent: "blue", accepts: ".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff", popular: true, status: "available", options: [{ id: "target_format", label: "Save as", type: "radio", choices: [{ value: "webp", label: "WebP", hint: "Best for websites" }, { value: "jpg", label: "JPG", hint: "Opens everywhere" }, { value: "png", label: "PNG", hint: "No quality loss" }], defaultValue: "webp" }] },
  { id: "resize-image", name: "Resize Image", description: "Change image dimensions to any size", longDescription: "Changes a picture’s dimensions. You see the new size as you set it.", category: "image", Icon: Gauge, accent: "blue", accepts: ".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff", status: "available", options: [
    { id: "mode", label: "How to resize?", type: "radio", choices: [{ value: "percent", label: "By percentage", hint: "Keeps the shape" }, { value: "fit", label: "Fit within a size", hint: "Keeps the shape" }, { value: "exact", label: "Exact size", hint: "May stretch" }], defaultValue: "percent" },
    { id: "percent", label: "Scale", type: "slider", min: 10, max: 200, step: 5, unit: "%", defaultValue: 50, showIf: { option: "mode", values: ["percent"] } },
    { id: "width", label: "Width", type: "number", unit: "px", min: 1, max: 12000, defaultValue: "", placeholder: "e.g. 1200", showIf: { option: "mode", values: ["fit", "exact"] } },
    { id: "height", label: "Height", type: "number", unit: "px", min: 1, max: 12000, defaultValue: "", placeholder: "e.g. 800", showIf: { option: "mode", values: ["fit", "exact"] } },
  ] },
  { id: "crop-image", name: "Crop Image", description: "Trim images to any shape or ratio", longDescription: "Drag the frame over the part you want to keep.", category: "image", Icon: Crop, accent: "blue", accepts: ".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff", status: "available", options: [] },
  { id: "bulk-rename", name: "Bulk Rename", description: "Rename hundreds of files at once", longDescription: "Reads each document and names it by what's inside, such as its account or invoice number.", category: "file", Icon: Tag, accent: "teal", accepts: ".pdf,.jpg,.jpeg,.png", popular: true, status: "available", options: [] },
  { id: "zip-files", name: "Zip Files", description: "Bundle multiple files into one ZIP", longDescription: "Packs files of any kind into one ZIP.", category: "file", Icon: Archive, accent: "teal", accepts: "*", status: "available", options: [], combinesFiles: true },
  { id: "unzip-files", name: "Unzip Files", description: "Extract ZIP and TAR archives", longDescription: "Opens a ZIP or TAR so you can take out one file or all of them.", category: "file", Icon: Folder, accent: "teal", accepts: ".zip,.tar,.tgz,.gz,.bz2", status: "available", options: [] },
];

export interface BlogPost {
  id: string; title: string; excerpt: string; tag: string;
  readTime: string; date: string; Icon: React.ComponentType<{ size?: number; className?: string }>;
}

export const BLOG_POSTS: BlogPost[] = [
  { id: "compress-pdf-guide", title: "How to compress a PDF without losing quality", excerpt: "Large PDF files slow everything down — emails bounce, uploads time out, and storage fills up fast. Here's how to make them smaller without sacrificing clarity.", tag: "PDF", readTime: "4 min read", date: "Aug 8, 2026", Icon: Minimize2 },
  { id: "image-tips", title: "5 ways to compress images for your website", excerpt: "Slow-loading images are the single biggest drag on page speed. These five steps will cut your image weight dramatically without making them look worse.", tag: "Images", readTime: "5 min read", date: "Jul 22, 2026", Icon: Image },
  { id: "bulk-rename-guide", title: "How to batch rename files in seconds", excerpt: "Got hundreds of files named 'IMG_4021.jpg'? A good bulk rename tool turns a boring hour of clicking into a ten-second job.", tag: "Files", readTime: "3 min read", date: "Jul 10, 2026", Icon: Tag },
  { id: "pdf-vs-word", title: "PDF or Word — when to use each format", excerpt: "Both formats have their place. Knowing which to reach for saves confusion when sharing, printing, or handing off a document to someone else.", tag: "PDF", readTime: "4 min read", date: "Jun 28, 2026", Icon: FileText },
];
