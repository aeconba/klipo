import fs from "node:fs/promises";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/server/http";
import { getJob, toPublicJob } from "@/lib/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = async (_request: Request, { params }: RouteContext) => {
  const job = getJob((await params).id);
  if (!job) return jsonError("İşlem bulunamadı veya süresi doldu.", 404);
  return NextResponse.json(toPublicJob(job));
};

export const DELETE = async (_request: Request, { params }: RouteContext) => {
  const job = getJob((await params).id);
  if (!job) return new NextResponse(null, { status: 204 });
  job.child?.kill("SIGKILL");
  if (job.status === "running") Object.assign(job, { status: "error", stage: "İptal edildi", error: "İptal edildi." });
  await fs.rm(job.dir, { recursive: true, force: true });
  return new NextResponse(null, { status: 204 });
};
