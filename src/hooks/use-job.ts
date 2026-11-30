"use client";
import { useEffect, useState } from "react";
import type { PublicJob } from "@/lib/api";

const POLL_INTERVAL_MS = 700;
const RETRY_INTERVAL_MS = 2000;

export const useJob = (jobId: string | null) => {
  const [job, setJob] = useState<PublicJob | null>(null);

  useEffect(() => {
    setJob(null);
    if (!jobId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const response = await fetch(`/api/jobs/${jobId}`, { cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        if (!response.ok) {
          setJob({ id: jobId, status: "error", stage: "Hata", progress: null, error: data.error });
          return;
        }
        setJob(data as PublicJob);
        if (data.status === "running") timer = setTimeout(poll, POLL_INTERVAL_MS);
      } catch {
        if (active) timer = setTimeout(poll, RETRY_INTERVAL_MS);
      }
    };

    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [jobId]);

  return job;
};
