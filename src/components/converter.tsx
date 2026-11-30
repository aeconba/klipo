"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Download, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, Presentation, RefreshCw, Trash2, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JobProgress } from "@/components/job-progress";
import { useJob } from "@/hooks/use-job";
import { cancelJob, triggerFileDownload, uploadForConversion } from "@/lib/api";
import { ACCEPTED_EXTENSIONS, CATEGORIES, detectCategory, getExtension, getTargets, type FileCategory } from "@/lib/formats";
import { cn, formatBytes } from "@/lib/utils";

type QueueItem = {
  id: string;
  file: File;
  category: FileCategory;
  target: string;
  uploadProgress: number | null;
  jobId: string | null;
  error: string | null;
};

const CATEGORY_ICONS: Record<FileCategory, typeof FileVideo> = {
  video: FileVideo,
  audio: FileAudio,
  image: FileImage,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
};

const PREFERRED_TARGETS: Record<FileCategory, string> = {
  video: "mp4",
  audio: "mp3",
  image: "png",
  document: "pdf",
  spreadsheet: "xlsx",
  presentation: "pdf",
};

const pickDefaultTarget = (fileName: string, category: FileCategory) => {
  const targets = getTargets(fileName);
  return targets.includes(PREFERRED_TARGETS[category]) ? PREFERRED_TARGETS[category] : targets[0];
};

const createQueueItem = (file: File): QueueItem | null => {
  const category = detectCategory(file.name);
  if (!category) return null;
  return {
    id: crypto.randomUUID(),
    file,
    category,
    target: pickDefaultTarget(file.name, category),
    uploadProgress: null,
    jobId: null,
    error: null,
  };
};

export const Converter = () => {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const addFiles = (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    const accepted = files.map(createQueueItem).filter((item): item is QueueItem => item !== null);
    const rejected = files.filter((file) => !detectCategory(file.name));
    if (rejected.length) {
      toast.error("Bazı dosyalar desteklenmiyor", { description: rejected.map((file) => file.name).join(", ") });
    }
    setItems((current) => [...current, ...accepted]);
  };

  const convertItem = async (item: QueueItem) => {
    updateItem(item.id, { uploadProgress: 0, error: null, jobId: null });
    try {
      const job = await uploadForConversion(item.file, item.target, (percent) => updateItem(item.id, { uploadProgress: percent }));
      updateItem(item.id, { jobId: job.id, uploadProgress: null });
    } catch (error) {
      updateItem(item.id, { uploadProgress: null, error: (error as Error).message });
    }
  };

  const removeItem = (item: QueueItem) => {
    if (item.jobId) void cancelJob(item.jobId);
    setItems((current) => current.filter((entry) => entry.id !== item.id));
  };

  const pendingItems = items.filter((item) => !item.jobId && item.uploadProgress === null);

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    addFiles(event.dataTransfer.files);
  };

  return (
    <div className="space-y-4">
      <label
        htmlFor="file-input"
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "bg-card hover:border-brand/60 hover:bg-brand/5 focus-within:ring-ring/50 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-within:ring-[3px]",
          isDragging && "border-brand bg-brand/10"
        )}
      >
        <div className="bg-brand/10 text-brand grid size-12 place-items-center rounded-full">
          <UploadCloud className="size-6" />
        </div>
        <div className="space-y-1">
          <p className="font-medium">Dosyaları buraya sürükle ya da seç</p>
          <p className="text-muted-foreground text-sm">Video, ses, görsel, belge, tablo ve sunum dosyaları</p>
        </div>
        <input
          ref={inputRef}
          id="file-input"
          type="file"
          multiple
          accept={ACCEPTED_EXTENSIONS}
          className="sr-only"
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>

      {items.length > 0 && (
        <Card className="gap-0 divide-y py-0">
          {items.map((item) => (
            <QueueRow
              key={item.id}
              item={item}
              onTargetChange={(target) => updateItem(item.id, { target, error: null })}
              onConvert={() => convertItem(item)}
              onRemove={() => removeItem(item)}
            />
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()}>
              Dosya ekle
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => items.forEach(removeItem)}>
                <Trash2 />
                Temizle
              </Button>
              {pendingItems.length > 1 && (
                <Button size="sm" className="bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => pendingItems.forEach(convertItem)}>
                  <RefreshCw />
                  Tümünü dönüştür ({pendingItems.length})
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      <SupportedFormats />
    </div>
  );
};

type QueueRowProps = {
  item: QueueItem;
  onTargetChange: (target: string) => void;
  onConvert: () => void;
  onRemove: () => void;
};

const QueueRow = ({ item, onTargetChange, onConvert, onRemove }: QueueRowProps) => {
  const job = useJob(item.jobId);
  const Icon = CATEGORY_ICONS[item.category];
  const isUploading = item.uploadProgress !== null;
  const isProcessing = item.jobId !== null && (!job || job.status === "running");
  const isLocked = isUploading || isProcessing || job?.status === "done";
  const errorMessage = item.error ?? (job?.status === "error" ? job.error : null);

  useEffect(() => {
    if (job?.status === "error") toast.error(`${item.file.name} dönüştürülemedi`, { description: job.error });
  }, [job?.status, job?.error, item.file.name]);

  return (
    <div className="space-y-3 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-lg">
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={item.file.name}>
            {item.file.name}
          </p>
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <span>{formatBytes(item.file.size)}</span>
            <span aria-hidden>·</span>
            <span>{getExtension(item.file.name).toUpperCase()}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ArrowRight className="text-muted-foreground hidden size-4 sm:block" />
          <Select value={item.target} onValueChange={onTargetChange} disabled={isLocked}>
            <SelectTrigger className="w-24" aria-label="Hedef format">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {getTargets(item.file.name).map((target) => (
                <SelectItem key={target} value={target}>
                  {target.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="icon" onClick={onRemove} aria-label="Kaldır" title="Kaldır">
            <X />
          </Button>
        </div>
      </div>

      <RowAction
        item={item}
        jobStage={job?.stage}
        jobProgress={job?.progress ?? null}
        isDone={job?.status === "done"}
        fileSize={job?.fileSize}
        errorMessage={errorMessage ?? null}
        isUploading={isUploading}
        isProcessing={isProcessing}
        onConvert={onConvert}
      />
    </div>
  );
};

type RowActionProps = {
  item: QueueItem;
  jobStage?: string;
  jobProgress: number | null;
  isDone: boolean;
  fileSize?: number;
  errorMessage: string | null;
  isUploading: boolean;
  isProcessing: boolean;
  onConvert: () => void;
};

const RowAction = ({ item, jobStage, jobProgress, isDone, fileSize, errorMessage, isUploading, isProcessing, onConvert }: RowActionProps) => {
  if (isUploading) return <JobProgress stage="Yükleniyor" progress={item.uploadProgress} />;
  if (isProcessing) return <JobProgress stage={jobStage ?? "Başlatılıyor"} progress={jobProgress} />;

  if (isDone && item.jobId) {
    const jobId = item.jobId;
    return (
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-4" />
          Hazır{fileSize ? ` · ${formatBytes(fileSize)}` : ""}
        </span>
        <Button size="sm" onClick={() => triggerFileDownload(jobId)}>
          <Download />
          {item.target.toUpperCase()} indir
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <p className={cn("text-sm", errorMessage ? "text-destructive" : "text-muted-foreground")}>
        {errorMessage ?? `${CATEGORIES[item.category].label} → ${item.target.toUpperCase()}`}
      </p>
      <Button size="sm" variant={errorMessage ? "outline" : "default"} onClick={onConvert}>
        <RefreshCw />
        {errorMessage ? "Tekrar dene" : "Dönüştür"}
      </Button>
    </div>
  );
};

const SupportedFormats = () => (
  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
    {(Object.keys(CATEGORIES) as FileCategory[]).map((key) => {
      const Icon = CATEGORY_ICONS[key];
      return (
        <div key={key} className="bg-card/50 rounded-lg border p-3">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Icon className="text-brand size-4" />
            {CATEGORIES[key].label}
          </p>
          <div className="flex flex-wrap gap-1">
            {CATEGORIES[key].targets.map((target) => (
              <Badge key={target} variant="outline" className="text-muted-foreground font-mono text-[10px]">
                {target.toUpperCase()}
              </Badge>
            ))}
          </div>
        </div>
      );
    })}
  </div>
);
