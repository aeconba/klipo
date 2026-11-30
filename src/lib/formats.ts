export type FileCategory = "video" | "audio" | "image" | "document" | "spreadsheet" | "presentation";

type CategoryInfo = {
  label: string;
  inputs: string[];
  targets: string[];
};

export const CATEGORIES: Record<FileCategory, CategoryInfo> = {
  video: {
    label: "Video",
    inputs: ["mp4", "mkv", "mov", "avi", "webm", "flv", "wmv", "m4v", "3gp", "mpeg", "mpg", "ts", "ogv"],
    targets: ["mp4", "webm", "mkv", "mov", "avi", "gif", "mp3", "wav", "m4a", "ogg", "flac"],
  },
  audio: {
    label: "Ses",
    inputs: ["mp3", "wav", "ogg", "flac", "m4a", "aac", "opus", "wma", "aiff", "aif", "amr", "oga"],
    targets: ["mp3", "wav", "ogg", "flac", "m4a", "aac", "opus"],
  },
  image: {
    label: "Görsel",
    inputs: ["png", "jpg", "jpeg", "webp", "bmp", "gif", "tiff", "tif", "ico", "avif", "heic", "tga"],
    targets: ["png", "jpg", "webp", "bmp", "gif", "tiff", "ico", "avif", "pdf"],
  },
  document: {
    label: "Belge",
    inputs: ["doc", "docx", "odt", "rtf", "txt", "html", "htm", "md", "epub", "pages"],
    targets: ["pdf", "docx", "odt", "rtf", "txt", "html", "epub"],
  },
  spreadsheet: {
    label: "Tablo",
    inputs: ["xls", "xlsx", "ods", "csv", "tsv", "numbers"],
    targets: ["xlsx", "ods", "csv", "pdf", "html"],
  },
  presentation: {
    label: "Sunum",
    inputs: ["ppt", "pptx", "odp", "key"],
    targets: ["pptx", "odp", "pdf"],
  },
};

export const getExtension = (fileName: string) => fileName.split(".").pop()?.toLowerCase() ?? "";

export const detectCategory = (fileName: string): FileCategory | null => {
  const ext = getExtension(fileName);
  const match = (Object.keys(CATEGORIES) as FileCategory[]).find((key) => CATEGORIES[key].inputs.includes(ext));
  return match ?? null;
};

export const getTargets = (fileName: string) => {
  const category = detectCategory(fileName);
  if (!category) return [];
  const ext = getExtension(fileName).replace("jpeg", "jpg").replace("tif", "tiff");
  return CATEGORIES[category].targets.filter((target) => target !== ext);
};

export const ACCEPTED_EXTENSIONS = Object.values(CATEGORIES)
  .flatMap((category) => category.inputs)
  .map((ext) => `.${ext}`)
  .join(",");

export const VIDEO_QUALITIES = [2160, 1440, 1080, 720, 480, 360, 240, 144] as const;
export const AUDIO_BITRATES = [320, 256, 192, 128] as const;
