import fs from "node:fs/promises";
import path from "node:path";
import { CATEGORIES, detectCategory, getTargets, type FileCategory } from "@/lib/formats";
import { config } from "./config";
import { completeJob, type Job } from "./jobs";
import { ProcessError, run } from "./process";

const FFMPEG_TARGET_ARGS: Record<string, string[]> = {
  mp4: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"],
  mkv: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "192k"],
  mov: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k"],
  webm: ["-c:v", "libvpx-vp9", "-crf", "33", "-b:v", "0", "-deadline", "realtime", "-cpu-used", "8", "-row-mt", "1", "-c:a", "libopus", "-b:a", "128k"],
  avi: ["-c:v", "mpeg4", "-q:v", "4", "-c:a", "libmp3lame", "-b:a", "192k"],
  gif: ["-vf", "fps=12,scale='min(640,iw)':-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse", "-loop", "0", "-an"],
  mp3: ["-vn", "-c:a", "libmp3lame", "-q:a", "2"],
  wav: ["-vn", "-c:a", "pcm_s16le"],
  ogg: ["-vn", "-c:a", "libvorbis", "-q:a", "5"],
  flac: ["-vn", "-c:a", "flac"],
  m4a: ["-vn", "-c:a", "aac", "-b:a", "192k"],
  aac: ["-vn", "-c:a", "aac", "-b:a", "192k", "-f", "adts"],
  opus: ["-vn", "-c:a", "libopus", "-b:a", "128k"],
};

const IMAGE_TARGET_ARGS: Record<string, string[]> = {
  png: [],
  jpg: ["-q:v", "2"],
  webp: ["-c:v", "libwebp", "-quality", "85"],
  bmp: [],
  gif: [],
  tiff: [],
  ico: ["-vf", "scale='min(256,iw)':'min(256,ih)':force_original_aspect_ratio=decrease"],
  avif: ["-c:v", "libaom-av1", "-still-picture", "1", "-crf", "30", "-cpu-used", "6"],
};

const SOFFICE_FILTERS: Record<string, string> = {
  txt: "txt:Text (encoded):UTF8",
  csv: "csv:Text - txt - csv (StarCalc):44,34,76",
};

const SOFFICE_CATEGORIES: FileCategory[] = ["document", "spreadsheet", "presentation"];

const lastLines = (error: unknown) => {
  const stderr = error instanceof ProcessError ? error.stderr : "";
  return stderr.trim().split("\n").slice(-2).join(" ").slice(0, 300);
};

const probeDuration = async (inputPath: string) => {
  try {
    const { stdout } = await run(
      config.ffprobePath,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", inputPath],
      { timeoutMs: 30_000 }
    );
    const duration = Number.parseFloat(stdout);
    return Number.isFinite(duration) && duration > 0 ? duration : null;
  } catch {
    return null;
  }
};

const convertWithFfmpeg = async (job: Job, inputPath: string, outputPath: string, target: string, isImage: boolean) => {
  const duration = isImage ? null : await probeDuration(inputPath);
  const targetArgs = isImage ? [...IMAGE_TARGET_ARGS[target], "-frames:v", "1", "-update", "1"] : FFMPEG_TARGET_ARGS[target];
  const args = ["-hide_banner", "-nostdin", "-y", "-i", inputPath, "-map_metadata", "0", ...targetArgs, "-progress", "pipe:1", "-nostats", outputPath];

  job.stage = "Dönüştürülüyor";
  job.progress = duration ? 0 : null;
  try {
    await run(config.ffmpegPath, args, {
      timeoutMs: 60 * 60_000,
      onSpawn: (child) => (job.child = child),
      onLine: (line) => {
        if (!duration || !line.startsWith("out_time_us=")) return;
        const seconds = Number(line.split("=")[1]) / 1_000_000;
        if (Number.isFinite(seconds)) job.progress = Math.min(99, Math.max(0, Math.round((seconds / duration) * 100)));
      },
    });
  } catch (error) {
    throw new Error(`Dönüştürme başarısız: ${lastLines(error) || "dosya okunamadı"}`);
  }
};

const convertWithSoffice = async (job: Job, inputPath: string, target: string, category: FileCategory) => {
  const outDir = path.join(job.dir, "out");
  await fs.mkdir(outDir, { recursive: true });
  const filter = category === "spreadsheet" && target === "html" ? "html:HTML (StarCalc)" : SOFFICE_FILTERS[target] ?? target;
  const profileUrl = `file://${path.join(job.dir, "lo-profile")}`;

  job.stage = "Dönüştürülüyor";
  job.progress = null;
  try {
    await run(
      config.sofficePath,
      ["--headless", "--norestore", "--nologo", `-env:UserInstallation=${profileUrl}`, "--convert-to", filter, "--outdir", outDir, inputPath],
      { timeoutMs: 5 * 60_000, onSpawn: (child) => (job.child = child) }
    );
  } catch (error) {
    throw new Error(`Dönüştürme başarısız: ${lastLines(error) || "belge açılamadı"}`);
  }
  const [produced] = await fs.readdir(outDir);
  if (!produced) throw new Error("Bu dosya bu formata dönüştürülemedi.");
  return path.join(outDir, produced);
};

export const isSupportedConversion = (fileName: string, target: string) => getTargets(fileName).includes(target);

export const convertFile = async (job: Job, inputPath: string, originalName: string, target: string) => {
  const category = detectCategory(originalName);
  if (!category || !CATEGORIES[category].targets.includes(target)) {
    throw new Error("Bu dönüştürme desteklenmiyor.");
  }
  const baseName = path.parse(originalName).name || "dosya";
  const fileName = `${baseName}.${target}`;
  const usesSoffice = SOFFICE_CATEGORIES.includes(category) || (category === "image" && target === "pdf");

  if (usesSoffice) {
    const producedPath = await convertWithSoffice(job, inputPath, target, category);
    return completeJob(job, producedPath, fileName);
  }

  const outputPath = path.join(job.dir, `output.${target}`);
  await convertWithFfmpeg(job, inputPath, outputPath, target, category === "image");
  await completeJob(job, outputPath, fileName);
};
