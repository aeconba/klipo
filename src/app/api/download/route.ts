import { NextResponse } from "next/server";
import { downloadMedia, type MediaType } from "@/lib/server/downloader";
import { jsonError } from "@/lib/server/http";
import { createJob, runJob, toPublicJob, TooManyJobsError } from "@/lib/server/jobs";
import { assertPublicUrl, InvalidUrlError } from "@/lib/server/url-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DownloadBody = { url?: string; type?: string; quality?: string };

const MEDIA_TYPES: MediaType[] = ["mp4", "mp3"];

export const POST = async (request: Request) => {
  const body = (await request.json().catch(() => null)) as DownloadBody | null;
  const type = body?.type as MediaType;
  if (!body?.url) return jsonError("Bir link yapıştır.");
  if (!MEDIA_TYPES.includes(type)) return jsonError("Geçersiz format.");

  try {
    const url = await assertPublicUrl(body.url);
    const job = await createJob("Sıraya alındı");
    runJob(job, () => downloadMedia(job, url, type, String(body.quality ?? "best")));
    return NextResponse.json(toPublicJob(job), { status: 202 });
  } catch (error) {
    if (error instanceof TooManyJobsError) return jsonError(error.message, 429);
    if (error instanceof InvalidUrlError) return jsonError(error.message);
    throw error;
  }
};
