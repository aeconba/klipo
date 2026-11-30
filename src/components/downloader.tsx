"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ClipboardPaste, Clock, Download, Film, Link2, Loader2, Music, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JobProgress } from "@/components/job-progress";
import { useJob } from "@/hooks/use-job";
import { cancelJob, postJson, triggerFileDownload, type MediaInfo, type PublicJob } from "@/lib/api";
import { AUDIO_BITRATES, VIDEO_QUALITIES } from "@/lib/formats";
import { cn, formatBytes, formatDuration } from "@/lib/utils";

type MediaType = "mp4" | "mp3";

const FORMAT_OPTIONS: { value: MediaType; label: string; hint: string; icon: typeof Film }[] = [
  { value: "mp4", label: "MP4", hint: "Video", icon: Film },
  { value: "mp3", label: "MP3", hint: "Sadece ses", icon: Music },
];

const availableQualities = (heights: number[]) => {
  const maxHeight = heights[0] ?? 0;
  return VIDEO_QUALITIES.filter((quality) => quality <= maxHeight * 1.05);
};

const defaultQuality = (type: MediaType, heights: number[]) => {
  if (type === "mp3") return "192";
  const qualities = availableQualities(heights);
  return String(qualities.find((quality) => quality <= 1080) ?? "best");
};

export const Downloader = () => {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [isFetchingInfo, setIsFetchingInfo] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [type, setType] = useState<MediaType>("mp4");
  const [quality, setQuality] = useState("1080");
  const [jobId, setJobId] = useState<string | null>(null);
  const job = useJob(jobId);
  const downloadedJobRef = useRef<string | null>(null);

  const qualities = useMemo(() => availableQualities(info?.heights ?? []), [info]);

  useEffect(() => {
    if (job?.status !== "done" || downloadedJobRef.current === job.id) return;
    downloadedJobRef.current = job.id;
    triggerFileDownload(job.id);
    toast.success("İndirme başladı", { description: job.fileName });
  }, [job]);

  const resetResult = () => {
    if (jobId && job?.status === "running") void cancelJob(jobId);
    setJobId(null);
  };

  const fetchInfo = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) return toast.error("Önce bir link yapıştır.");
    resetResult();
    setInfo(null);
    setIsFetchingInfo(true);
    try {
      const media = await postJson<MediaInfo>("/api/info", { url: trimmedUrl });
      const initialType: MediaType = media.hasVideo ? "mp4" : "mp3";
      setInfo(media);
      setType(initialType);
      setQuality(defaultQuality(initialType, media.heights));
    } catch (error) {
      toast.error("Link okunamadı", { description: (error as Error).message });
    } finally {
      setIsFetchingInfo(false);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrl(text.trim());
    } catch {
      toast.error("Panoya erişilemedi", { description: "Linki Ctrl+V ile yapıştırabilirsin." });
    }
  };

  const changeType = (nextType: MediaType) => {
    setType(nextType);
    setQuality(defaultQuality(nextType, info?.heights ?? []));
  };

  const startDownload = async () => {
    setIsStarting(true);
    try {
      const created = await postJson<PublicJob>("/api/download", { url: url.trim(), type, quality });
      setJobId(created.id);
    } catch (error) {
      toast.error("İndirme başlatılamadı", { description: (error as Error).message });
    } finally {
      setIsStarting(false);
    }
  };

  const startOver = () => {
    resetResult();
    setInfo(null);
    setUrl("");
  };

  const isBusy = isStarting || job?.status === "running" || (jobId !== null && !job);

  return (
    <div className="space-y-4">
      <form onSubmit={fetchInfo} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Label htmlFor="media-url" className="sr-only">
            Video veya ses linki
          </Label>
          <Link2 className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            id="media-url"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://youtube.com/watch?v=..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            className="h-12 pr-11 pl-9 text-base"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={pasteFromClipboard}
            className="absolute top-1/2 right-1.5 size-9 -translate-y-1/2"
            aria-label="Panodan yapıştır"
            title="Panodan yapıştır"
          >
            <ClipboardPaste />
          </Button>
        </div>
        <Button type="submit" size="lg" className="h-12 sm:w-32" disabled={isFetchingInfo}>
          {isFetchingInfo ? <Loader2 className="animate-spin" /> : null}
          {isFetchingInfo ? "Okunuyor" : "Getir"}
        </Button>
      </form>

      {isFetchingInfo && <MediaSkeleton />}

      {info && (
        <Card className="animate-in fade-in-0 slide-in-from-bottom-2 gap-0 overflow-hidden py-0 duration-300">
          <div className="grid gap-0 sm:grid-cols-[240px_1fr]">
            <div className="bg-muted relative aspect-video sm:aspect-auto sm:h-full">
              {info.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={info.thumbnail} alt="" className="absolute inset-0 size-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="text-muted-foreground absolute inset-0 grid place-items-center">
                  {info.hasVideo ? <Film className="size-8" /> : <Music className="size-8" />}
                </div>
              )}
              {info.duration ? (
                <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
                  <Clock className="size-3" />
                  {formatDuration(info.duration)}
                </span>
              ) : null}
            </div>

            <CardContent className="space-y-4 p-5">
              <div className="space-y-1.5">
                <Badge variant="secondary">{info.platform}</Badge>
                <h3 className="line-clamp-2 leading-snug font-semibold text-pretty">{info.title}</h3>
                {info.uploader && <p className="text-muted-foreground text-sm">{info.uploader}</p>}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Format</Label>
                  <div role="radiogroup" aria-label="Format" className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1">
                    {FORMAT_OPTIONS.map(({ value, label, icon: Icon }) => {
                      const disabled = value === "mp4" && !info.hasVideo;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={type === value}
                          disabled={disabled || isBusy}
                          onClick={() => changeType(value)}
                          className={cn(
                            "focus-visible:ring-ring/50 flex h-8 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] disabled:opacity-50",
                            type === value ? "bg-background text-foreground shadow-sm dark:bg-input/40" : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Icon className="size-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="quality">Kalite</Label>
                  <Select value={quality} onValueChange={setQuality} disabled={isBusy}>
                    <SelectTrigger id="quality" className="h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {type === "mp4" ? (
                        <>
                          <SelectItem value="best">En yüksek</SelectItem>
                          {qualities.map((height) => (
                            <SelectItem key={height} value={String(height)}>
                              {height >= 2160 ? "4K" : height >= 1440 ? "2K" : `${height}p`}
                              {height >= 720 && height < 1440 ? " HD" : ""}
                            </SelectItem>
                          ))}
                        </>
                      ) : (
                        AUDIO_BITRATES.map((bitrate) => (
                          <SelectItem key={bitrate} value={String(bitrate)}>
                            {bitrate} kbps{bitrate === 320 ? " · En iyi" : ""}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <DownloadAction job={job} jobId={jobId} isStarting={isStarting} onStart={startDownload} onCancel={resetResult} onReset={startOver} />
            </CardContent>
          </div>
        </Card>
      )}
    </div>
  );
};

type DownloadActionProps = {
  job: PublicJob | null;
  jobId: string | null;
  isStarting: boolean;
  onStart: () => void;
  onCancel: () => void;
  onReset: () => void;
};

const DownloadAction = ({ job, jobId, isStarting, onStart, onCancel, onReset }: DownloadActionProps) => {
  if (jobId && (!job || job.status === "running")) {
    return (
      <div className="flex items-end gap-2">
        <JobProgress stage={job?.stage ?? "Başlatılıyor"} progress={job?.progress ?? null} className="flex-1" />
        <Button variant="ghost" size="icon" onClick={onCancel} aria-label="İptal et" title="İptal et" className="-mb-2.5">
          <X />
        </Button>
      </div>
    );
  }

  if (job?.status === "done") {
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 text-sm font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4" />
          Hazır{job.fileSize ? ` · ${formatBytes(job.fileSize)}` : ""}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => triggerFileDownload(job.id)}>
            <Download />
            Tekrar kaydet
          </Button>
          <Button variant="outline" onClick={onReset}>
            <RotateCcw />
            Yeni link
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {job?.status === "error" && <p className="text-destructive text-sm">{job.error}</p>}
      <Button size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90 w-full" onClick={onStart} disabled={isStarting}>
        {isStarting ? <Loader2 className="animate-spin" /> : <Download />}
        {job?.status === "error" ? "Tekrar dene" : "İndir"}
      </Button>
    </div>
  );
};

const MediaSkeleton = () => (
  <Card className="gap-0 overflow-hidden py-0" aria-hidden>
    <div className="grid sm:grid-cols-[240px_1fr]">
      <div className="bg-muted aspect-video animate-pulse sm:aspect-auto sm:h-48" />
      <div className="space-y-3 p-5">
        <div className="bg-muted h-5 w-20 animate-pulse rounded" />
        <div className="bg-muted h-5 w-4/5 animate-pulse rounded" />
        <div className="bg-muted h-4 w-1/3 animate-pulse rounded" />
        <div className="bg-muted mt-6 h-10 w-full animate-pulse rounded" />
      </div>
    </div>
  </Card>
);
