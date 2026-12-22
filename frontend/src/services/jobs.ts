import { api } from "./api";

export interface JobResult {
  id: string;
  status: "completed" | "failed" | string;
  output_files: string[];
  result_metadata?: any;
  error_information?: string | null;
}

/** Creates a job and waits for it (jobs finish inside the request on Vercel; locally we poll). */
export async function runJob(toolId: string, inputFiles: string[], configuration: Record<string, any> = {}, timeoutMs = 5 * 60_000): Promise<JobResult> {
  let job: JobResult = await api.createJob({ tool_id: toolId, input_files: inputFiles, configuration });
  const started = Date.now();
  let errors = 0;
  while (job.status !== "completed" && job.status !== "failed") {
    if (Date.now() - started > timeoutMs) throw new Error("This is taking too long. Please try again.");
    await new Promise(r => setTimeout(r, 800));
    try {
      job = await api.getJob(job.id);
      errors = 0;
    } catch (err) {
      if (++errors >= 5) throw err instanceof Error ? err : new Error("Lost connection to the server.");
    }
  }
  if (job.status === "failed") throw new Error(job.error_information || "Processing failed");
  return job;
}

/** Downloads a processed file into memory (e.g. to preview a cleaned signature). */
export async function fetchOutput(fileId: string): Promise<Blob> {
  const base = import.meta.env.VITE_API_BASE_URL ?? "/api";
  const res = await fetch(`${base}/files/${encodeURIComponent(fileId)}/download`);
  if (!res.ok) throw new Error("Couldn't load the processed file.");
  return res.blob();
}
