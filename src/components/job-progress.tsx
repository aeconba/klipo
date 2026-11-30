import { Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

type JobProgressProps = {
  stage: string;
  progress: number | null;
  className?: string;
};

export const JobProgress = ({ stage, progress, className }: JobProgressProps) => (
  <div className={cn("space-y-2", className)} aria-live="polite">
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground flex items-center gap-2">
        <Loader2 className="size-3.5 animate-spin" />
        {stage}
      </span>
      {progress !== null && <span className="font-medium tabular-nums">%{progress}</span>}
    </div>
    {progress === null ? (
      <div className="bg-brand/20 relative h-2 overflow-hidden rounded-full">
        <div className="bg-brand absolute inset-y-0 w-1/3 animate-[indeterminate_1.2s_ease-in-out_infinite] rounded-full" />
      </div>
    ) : (
      <Progress value={progress} />
    )}
  </div>
);
