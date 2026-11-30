import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config";
import { completeJob, type Job } from "./jobs";
import { ProcessError, run } from "./process";

export type MediaType = "mp4" | "mp3";

export type MediaInfo = {
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  platform: string;
  heights: number[];
  hasVideo: boolean;
};

type YtDlpFormat = { height?: number | null; vcodec?: string | null; ext?: string | null };

type YtDlpInfo = {
  title?: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
  channel?: string;
  extractor_key?: string;
  formats?: YtDlpFormat[];
  vcodec?: string;
  height?: number;
  ext?: string;
};

const PROGRESS_MARK = "[klipo]";
const AUDIO_EXTENSIONS = ["mp3", "m4a", "aac", "ogg", "opus", "wav", "flac", "weba"];
const SIDE_FILE_PATTERN = /\.(part|ytdl|temp|jpg|jpeg|png|webp|json|vtt|srt)$/i;

const baseArgs = (cookiePath: string | null) => {
  const args = ["--no-playlist", "--no-warnings"];
  if (cookiePath) args.push("--cookies", cookiePath);
  if (config.ytDlpProxy) args.push("--proxy", config.ytDlpProxy);
  if (config.ytDlpJsRuntime) args.push("--js-runtimes", config.ytDlpJsRuntime);
  if (config.ffmpegPath !== "ffmpeg") args.push("--ffmpeg-location", config.ffmpegPath);
  return args;
};

// yt-dlp writes refreshed cookies back to the file, but secret mounts (e.g. Render's /etc/secrets) are read-only.
const withCookies = async <T,>(dir: string, work: (cookiePath: string | null) => Promise<T>) => {
  if (!config.ytDlpCookies) return work(null);
  await fs.mkdir(dir, { recursive: true });
  const cookiePath = path.join(dir, `cookies-${randomUUID()}.txt`);
  try {
    await fs.copyFile(config.ytDlpCookies, cookiePath);
  } catch {
    return work(null);
  }
  try {
    return await work(cookiePath);
  } finally {
    await fs.rm(cookiePath, { force: true });
  }
};

const friendlyError = (error: unknown) => {
  const stderr = error instanceof ProcessError ? error.stderr : "";
  const rules: [RegExp, string][] = [
    [/Unsupported URL/i, "Bu site veya link desteklenmiyor."],
    [/confirm you.?re not a bot|Sign in to confirm/i, "Platform bot doğrulaması istedi. Sunucu yöneticisinin çerez (YTDLP_COOKIES) eklemesi gerekiyor."],
    [/Private video|login required|requires authentication|log in|logged-in/i, "Bu içerik gizli ya da giriş gerektiriyor."],
    [/Video unavailable|has been removed|does not exist|404/i, "Bu içerik kaldırılmış veya bulunamadı."],
    [/Requested format is not available/i, "Seçtiğin kalite mevcut değil, başka bir kalite dene."],
    [/No video could be found|no video in this/i, "Bu linkte video bulunamadı."],
    [/age/i, "Bu içerik yaş doğrulaması gerektiriyor."],
  ];
  const matched = rules.find(([pattern]) => pattern.test(stderr));
  if (matched) return matched[1];
  const lastError = stderr.split("\n").reverse().find((line) => line.startsWith("ERROR:"));
  if (lastError) return lastError.replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/, "");
  return error instanceof Error ? error.message : "İndirme başarısız oldu.";
};

const collectHeights = (info: YtDlpInfo) => {
  const heights = (info.formats ?? [])
    .filter((format) => format.vcodec !== "none" && typeof format.height === "number")
    .map((format) => format.height as number);
  if (typeof info.height === "number") heights.push(info.height);
  return [...new Set(heights)].sort((a, b) => b - a);
};

export const fetchMediaInfo = async (url: string): Promise<MediaInfo> => {
  try {
    const { stdout } = await withCookies(config.workDir, (cookiePath) =>
      run(config.ytDlpPath, [...baseArgs(cookiePath), "-J", url], { timeoutMs: 60_000 })
    );
    const info = JSON.parse(stdout) as YtDlpInfo;
    const heights = collectHeights(info);
    const formats = info.formats?.length ? info.formats : [info];
    const hasVideo =
      heights.length > 0 ||
      formats.some((format) => format.vcodec !== "none" && !AUDIO_EXTENSIONS.includes(format.ext ?? ""));
    return {
      title: info.title ?? "İsimsiz",
      thumbnail: info.thumbnail ?? null,
      duration: info.duration ?? null,
      uploader: info.uploader ?? info.channel ?? null,
      platform: info.extractor_key ?? "Web",
      heights,
      hasVideo,
    };
  } catch (error) {
    throw new Error(friendlyError(error));
  }
};

const formatArgs = (type: MediaType, quality: string) => {
  if (type === "mp3") {
    const bitrate = /^\d+$/.test(quality) ? quality : "192";
    return ["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", `${bitrate}K`, "--embed-metadata"];
  }
  const height = /^\d+$/.test(quality) ? Number(quality) : null;
  const selector = height ? `bv*[height<=${height}]+ba/b[height<=${height}]/bv*+ba/b` : "bv*+ba/b";
  const sort = height ? `res:${height},vcodec:h264,acodec:m4a` : "vcodec:h264,acodec:m4a";
  return ["-f", selector, "-S", sort, "--merge-output-format", "mp4", "--remux-video", "mp4", "--embed-metadata"];
};

const findOutputFile = async (dir: string) => {
  const names = (await fs.readdir(dir)).filter((name) => !SIDE_FILE_PATTERN.test(name));
  const files = await Promise.all(
    names.map(async (name) => ({ name, size: (await fs.stat(path.join(dir, name))).size }))
  );
  const largest = files.sort((a, b) => b.size - a.size)[0];
  if (!largest) throw new Error("İndirilen dosya bulunamadı.");
  return largest.name;
};

const createProgressHandler = (job: Job, type: MediaType) => {
  let streamIndex = 0;
  return (line: string) => {
    if (line.startsWith(PROGRESS_MARK)) {
      const [downloaded, total, estimate] = line.slice(PROGRESS_MARK.length).trim().split(" ").map(Number);
      const size = total || estimate;
      if (size) job.progress = Math.min(99, Math.round((downloaded / size) * 100));
      return;
    }
    if (line.includes("Destination:") && line.startsWith("[download]")) {
      streamIndex += 1;
      job.stage = type === "mp4" && streamIndex > 1 ? "Ses indiriliyor" : "İndiriliyor";
      job.progress = 0;
      return;
    }
    if (/^\[(Merger|VideoRemuxer|FixupM3u8|FixupM4a)\]/.test(line)) {
      job.stage = "Video hazırlanıyor";
      job.progress = null;
      return;
    }
    if (line.startsWith("[ExtractAudio]")) {
      job.stage = "MP3'e dönüştürülüyor";
      job.progress = null;
    }
  };
};

export const downloadMedia = async (job: Job, url: string, type: MediaType, quality: string) => {
  const buildArgs = (cookiePath: string | null) => [
    ...baseArgs(cookiePath),
    "--newline",
    "--windows-filenames",
    "--progress-template",
    `download:${PROGRESS_MARK} %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s`,
    "-o",
    path.join(job.dir, "%(title).150B.%(ext)s"),
    ...formatArgs(type, quality),
    url,
  ];
  job.stage = "Bağlanılıyor";
  try {
    await withCookies(path.join(config.workDir, "cookies"), (cookiePath) =>
      run(config.ytDlpPath, buildArgs(cookiePath), {
        timeoutMs: 30 * 60_000,
        onLine: createProgressHandler(job, type),
        onSpawn: (child) => (job.child = child),
      })
    );
  } catch (error) {
    throw new Error(friendlyError(error));
  }
  const fileName = await findOutputFile(job.dir);
  await completeJob(job, path.join(job.dir, fileName), fileName);
};
