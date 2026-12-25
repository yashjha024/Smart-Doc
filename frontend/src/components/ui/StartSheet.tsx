import { useState } from "react";
import { Plus } from "lucide-react";
import { TOOLS, type ToolDef } from "../../config/tools";
import { acceptedExtensions, plural } from "../../utils/fileTypes";
import { formatBytes } from "../../utils/format";
import { FileDrop } from "../workspace/DropArea";
import { Btn } from "./Btn";
import { ToolRow } from "./ToolRow";

/** Working tools that take every one of these files. */
function toolsFor(files: File[]): ToolDef[] {
  return TOOLS.filter(t => {
    if (t.status === "coming-soon") return false;
    if (files.length > 1 && (t.id === "sign-pdf" || t.id === "verify-pdf")) return false; // one PDF at a time
    const exts = acceptedExtensions(t.accepts);
    return !exts || files.every(f => exts.some(e => f.name.toLowerCase().endsWith(e)));
  });
}

/** The sheet on the home page: add files first, then pick from the tools that take them. */
export function StartSheet({ onPick }: { onPick: (tool: ToolDef, files: File[]) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <FileDrop accepts="*" onFiles={setFiles}>
      {(open, dragging) => (
        <div className={`sheet min-h-[380px] flex flex-col transition-transform duration-200 motion-reduce:transition-none ${dragging ? "-translate-y-2" : ""}`}>
          {files.length === 0 || dragging ? (
            <div onClick={open} className="flex-1 flex flex-col items-center justify-center text-center gap-5 p-8 cursor-pointer">
              <p className="font-display text-2xl">{dragging ? "Let go to add" : "Drop any file here"}</p>
              <Btn sz="lg"><Plus size={18} /> Choose files</Btn>
              <p className="text-sm text-muted-foreground max-w-[34ch]">Nothing is uploaded until you pick a tool.</p>
            </div>
          ) : (
            <div className="p-5 sm:p-6" aria-live="polite">
              <div className="px-3 pr-8 mb-4">
                <p className="font-data text-lg font-semibold truncate" title={files.map(f => f.name).join(", ")}>{files.length === 1 ? files[0].name : plural(files.length, "file")}</p>
                <p className="font-data text-sm text-muted-foreground">
                  {formatBytes(files.reduce((n, f) => n + f.size, 0))}
                  <button onClick={() => setFiles([])} className="ml-3 text-sm text-link underline underline-offset-4">Choose something else</button>
                </p>
              </div>
              <p className="px-3 mb-1 text-sm text-muted-foreground">What do you want to do with {files.length === 1 ? "it" : "them"}?</p>
              <ul className="grid sm:grid-cols-2">
                {toolsFor(files).map(t => <li key={t.id}><ToolRow tool={t} describe={false} onClick={() => onPick(t, files)} /></li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </FileDrop>
  );
}
