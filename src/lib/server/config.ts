import os from "node:os";
import path from "node:path";

const numberFromEnv = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const config = {
  ytDlpPath: process.env.YTDLP_PATH || "yt-dlp",
  ffmpegPath: process.env.FFMPEG_PATH || "ffmpeg",
  ffprobePath: process.env.FFPROBE_PATH || "ffprobe",
  sofficePath: process.env.SOFFICE_PATH || "soffice",
  ytDlpCookies: process.env.YTDLP_COOKIES || "",
  ytDlpProxy: process.env.YTDLP_PROXY || "",
  ytDlpJsRuntime: process.env.YTDLP_JS_RUNTIME ?? "node",
  workDir: process.env.WORK_DIR || path.join(os.tmpdir(), "klipo"),
  maxUploadBytes: numberFromEnv("MAX_UPLOAD_MB", 500) * 1024 * 1024,
  maxConcurrentJobs: numberFromEnv("MAX_CONCURRENT_JOBS", 4),
  jobTtlMs: numberFromEnv("JOB_TTL_MINUTES", 30) * 60 * 1000,
  allowPrivateUrls: process.env.ALLOW_PRIVATE_URLS === "1",
};
