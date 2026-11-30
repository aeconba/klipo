import { NextResponse } from "next/server";
import { fetchMediaInfo } from "@/lib/server/downloader";
import { jsonError } from "@/lib/server/http";
import { assertPublicUrl } from "@/lib/server/url-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = async (request: Request) => {
  const body = (await request.json().catch(() => null)) as { url?: string } | null;
  if (!body?.url) return jsonError("Bir link yapıştır.");
  try {
    const url = await assertPublicUrl(body.url);
    const info = await fetchMediaInfo(url);
    return NextResponse.json(info);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Link okunamadı.", 422);
  }
};
