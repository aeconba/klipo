import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import { getExtension } from "@/lib/formats";
import { config } from "@/lib/server/config";
import { convertFile, isSupportedConversion } from "@/lib/server/converter";
import { jsonError } from "@/lib/server/http";
import { createJob, failJob, runJob, toPublicJob, TooManyJobsError } from "@/lib/server/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

class UploadTooLargeError extends Error {}

const limitSize = (maxBytes: number) => {
  let received = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;
      if (received > maxBytes) return callback(new UploadTooLargeError());
      callback(null, chunk);
    },
  });
};

const readFileName = (request: Request) => {
  try {
    return path.basename(decodeURIComponent(request.headers.get("x-file-name") ?? ""));
  } catch {
    return "";
  }
};

export const POST = async (request: Request) => {
  const fileName = readFileName(request);
  const target = (request.headers.get("x-target-format") ?? "").toLowerCase();
  const declaredSize = Number(request.headers.get("content-length") ?? 0);
  const maxMb = Math.round(config.maxUploadBytes / 1024 / 1024);

  if (!fileName || !request.body) return jsonError("Dosya bulunamadı.");
  if (!isSupportedConversion(fileName, target)) return jsonError("Bu dönüştürme desteklenmiyor.");
  if (declaredSize > config.maxUploadBytes) return jsonError(`Dosya en fazla ${maxMb} MB olabilir.`, 413);

  let job;
  try {
    job = await createJob("Yükleniyor");
  } catch (error) {
    if (error instanceof TooManyJobsError) return jsonError(error.message, 429);
    throw error;
  }

  const inputPath = path.join(job.dir, `input.${getExtension(fileName)}`);
  try {
    await pipeline(
      Readable.fromWeb(request.body as WebReadableStream<Uint8Array>),
      limitSize(config.maxUploadBytes),
      fs.createWriteStream(inputPath)
    );
  } catch (error) {
    const message = error instanceof UploadTooLargeError ? `Dosya en fazla ${maxMb} MB olabilir.` : "Yükleme yarıda kaldı.";
    failJob(job, message);
    return jsonError(message, error instanceof UploadTooLargeError ? 413 : 400);
  }

  runJob(job, () => convertFile(job, inputPath, fileName, target));
  return NextResponse.json(toPublicJob(job), { status: 202 });
};
