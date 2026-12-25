import type { ToolDef } from "../config/tools";
import type { AppRoute } from "../types/navigation";
import { useHandedOff } from "../lib/handoff";
import { useToolJob } from "../hooks/useToolJob";
import { Btn } from "../components/ui/Btn";
import { ToolHeader } from "../components/ui/ToolHeader";
import { DropArea } from "../components/workspace/DropArea";
import { CropView } from "../components/workspace/CropView";
import { FilesView } from "../components/workspace/FilesView";
import { OrderView } from "../components/workspace/OrderView";
import { ResizeView } from "../components/workspace/ResizeView";
import { SplitView } from "../components/workspace/SplitView";

const VIEWS: Record<string, typeof FilesView> = {
  "crop-image": CropView,
  "resize-image": ResizeView,
  "split-pdf": SplitView,
  "merge-pdf": OrderView,
  "image-to-pdf": OrderView,
};

const DROP_TITLE = { pdf: "Drop your PDFs here", image: "Drop your pictures here", file: "Drop your files here" };

/** Every tool's page. What it shows once it has files is up to the tool's own view. */
export function ToolWorkspacePage({ tool, onNav }: { tool: ToolDef; onNav: (p: AppRoute) => void }) {
  const job = useToolJob(tool);
  useHandedOff(job.add);
  const View = VIEWS[tool.id] ?? FilesView;
  const title = tool.id === "image-to-pdf" ? DROP_TITLE.image : tool.id === "unzip-files" ? "Drop a ZIP or TAR here" : DROP_TITLE[tool.category];
  return (
    <div className="flex-1 bg-background pt-[64px]">
      <div className="max-w-6xl mx-auto px-5 lg:px-8">
        <ToolHeader tool={tool} onNav={onNav} />
        {tool.status === "coming-soon" ? (
          <div className="py-16 max-w-md">
            <p className="text-lg text-foreground mb-5">{tool.name} isn't built yet.</p>
            <Btn v="secondary" onClick={() => onNav("home")}>See the tools that work</Btn>
          </div>
        ) : job.files.length === 0 ? <div className="pb-20"><DropArea accepts={tool.accepts} title={title} onFiles={job.add} /></div>
          : <View tool={tool} job={job} />}
      </div>
    </div>
  );
}
