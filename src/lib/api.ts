export type JobStatus = "running" | "done" | "error";

export type PublicJob = {
  id: string;
  status: JobStatus;
  stage: string;
  progress: number | null;
  error?: string;
  fileName?: string;
  fileSize?: number;
};

export type MediaInfo = {
  title: string;
  thumbnail: string | null;
  duration: number | null;
  uploader: string | null;
  platform: string;
  heights: number[];
  hasVideo: boolean;
};

export class ApiError extends Error {}

export const postJson = async <T,>(url: string, body: unknown): Promise<T> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error ?? "Bir şeyler ters gitti, tekrar dene.");
  return data as T;
};

export const jobFileUrl = (jobId: string) => `/api/jobs/${jobId}/file`;

export const cancelJob = (jobId: string) => fetch(`/api/jobs/${jobId}`, { method: "DELETE" }).catch(() => undefined);

export const triggerFileDownload = (jobId: string) => {
  const anchor = document.createElement("a");
  anchor.href = jobFileUrl(jobId);
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
};

export const uploadForConversion = (file: File, target: string, onProgress: (percent: number) => void) =>
  new Promise<PublicJob>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/convert");
    request.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    request.setRequestHeader("x-target-format", target);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      const data = JSON.parse(request.responseText || "{}");
      if (request.status >= 200 && request.status < 300) return resolve(data as PublicJob);
      reject(new ApiError(data.error ?? "Yükleme başarısız oldu."));
    };
    request.onerror = () => reject(new ApiError("Bağlantı koptu, tekrar dene."));
    request.send(file);
  });
