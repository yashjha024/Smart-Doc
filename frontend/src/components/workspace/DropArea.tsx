import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { GRID_BG } from "../../config/accents";
import { getUploadConfig } from "../../services/api";
import { describeAccepts } from "../../utils/fileTypes";
import { Btn } from "../ui/Btn";

function useMaxUpload() {
  const [mb, setMb] = useState(50);
  useEffect(() => { getUploadConfig().then(c => setMb(c.max_upload_mb)).catch(() => { /* keep the default */ }); }, []);
  return mb;
}

/** File picker plus drop target. `children` gets a function that opens the picker. */
export function FileDrop({ accepts, multiple = true, onFiles, className = "", children }: {
  accepts: string; multiple?: boolean; onFiles: (files: File[]) => void; className?: string;
  children: (openPicker: () => void, dragging: boolean) => ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0); // dragenter/leave fire for every child, so count them
  const [dragging, setDragging] = useState(false);
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes("Files");
  const stop = () => { depth.current = 0; setDragging(false); };
  return (
    <div className={className}
      onDragEnter={e => { if (hasFiles(e)) { depth.current++; setDragging(true); } }}
      onDragOver={e => { if (hasFiles(e)) e.preventDefault(); }}
      onDragLeave={e => { if (hasFiles(e) && --depth.current <= 0) stop(); }}
      onDrop={e => { if (!hasFiles(e)) return; e.preventDefault(); stop(); const f = Array.from(e.dataTransfer.files); if (f.length) onFiles(multiple ? f : f.slice(0, 1)); }}>
      <input ref={input} type="file" className="hidden" multiple={multiple} accept={accepts === "*" ? undefined : accepts}
        onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) onFiles(f); }} />
      {children(() => input.current?.click(), dragging)}
    </div>
  );
}

/** What a tool shows before it has a file. */
export function DropArea({ accepts, title, multiple = true, onFiles }: { accepts: string; title: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const max = useMaxUpload();
  return (
    <FileDrop accepts={accepts} multiple={multiple} onFiles={onFiles}>
      {(open, dragging) => (
        <div onClick={open} style={GRID_BG}
          className={`min-h-[56vh] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center gap-5 px-6 py-12 cursor-pointer transition-colors ${dragging ? "border-primary bg-primary/[0.06]" : "border-foreground/15 hover:border-foreground/30"}`}>
          <p className="text-2xl sm:text-3xl font-medium text-foreground tracking-tight" style={{ fontFamily: "var(--font-display)" }}>{dragging ? "Let go to add" : title}</p>
          <Btn v="primary" sz="lg" onClick={() => { /* the click bubbles to the area, which opens the picker */ }}><Plus size={16} /> Choose {multiple ? "files" : "a file"}</Btn>
          <p className="text-sm text-foreground/70">{describeAccepts(accepts).replace(/^any/, "Any")}, up to {max} MB each. Deleted after an hour.</p>
        </div>
      )}
    </FileDrop>
  );
}
