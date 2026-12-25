import { useEffect, useState } from "react";
import { fetchOutput } from "../../services/jobs";
import { formatBytes } from "../../utils/format";
import { useObjectUrl } from "./previews";

/** The original and the compressed picture on top of each other, with a line you drag between them. */
export function CompareSlider({ file, output, before, after }: { file: File; output: string; before: number; after: number }) {
  const [result, setResult] = useState<Blob | null>(null);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(50);
  const oldUrl = useObjectUrl(file), newUrl = useObjectUrl(result);
  useEffect(() => {
    let live = true;
    setResult(null); setFailed(false);
    fetchOutput(output).then(b => { if (live) setResult(b); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [output]);
  const tag = "absolute bottom-2 px-2 py-1 rounded-md bg-black/70 text-white text-xs pointer-events-none";
  return (
    <figure className="flex justify-center">
      <div className="relative select-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
        {oldUrl && <img src={oldUrl} alt="Original picture" draggable={false} className="block max-w-full max-h-[60vh]" />}
        {newUrl && (
          <>
            <img src={newUrl} alt="Compressed picture" draggable={false} className="absolute inset-0 w-full h-full" style={{ clipPath: `inset(0 0 0 ${at}%)` }} />
            <span className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.3)] pointer-events-none" style={{ left: `${at}%` }}>
              <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white shadow-md flex items-center justify-center text-neutral-700 text-xs">◂▸</span>
            </span>
            <span className={`${tag} left-2`}>Original {formatBytes(before)}</span>
            <span className={`${tag} right-2`}>Compressed {formatBytes(after)}</span>
            <input type="range" min={0} max={100} value={at} onChange={e => setAt(Number(e.target.value))} aria-label="Compare the original with the compressed picture"
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize" />
          </>
        )}
        {failed && <figcaption className={`${tag} left-2`}>The comparison couldn't be loaded</figcaption>}
      </div>
    </figure>
  );
}
