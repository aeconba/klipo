import fs from "node:fs";
import { Readable } from "node:stream";
import { contentDisposition, jsonError, mimeTypeFor } from "@/lib/server/http";
import { getJob } from "@/lib/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = async (_request: Request, { params }: RouteContext) => {
  const job = getJob((await params).id);
  if (!job?.filePath || !job.fileName || job.status !== "done") {
    return jsonError("Dosya hazır değil veya süresi doldu.", 404);
  }
  if (!fs.existsSync(job.filePath)) return jsonError("Dosyanın süresi doldu.", 410);

  const stream = Readable.toWeb(fs.createReadStream(job.filePath)) as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": mimeTypeFor(job.fileName),
      "Content-Length": String(job.fileSize ?? ""),
      "Content-Disposition": contentDisposition(job.fileName),
      "Cache-Control": "no-store",
    },
  });
};
