import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { ChildProcess } from "node:child_process";
import { config } from "./config";

export type JobStatus = "running" | "done" | "error";

export type Job = {
  id: string;
  status: JobStatus;
  stage: string;
  progress: number | null;
  error?: string;
  dir: string;
  filePath?: string;
  fileName?: string;
  fileSize?: number;
  createdAt: number;
  child?: ChildProcess;
};

export type PublicJob = Pick<Job, "id" | "status" | "stage" | "progress" | "error" | "fileName" | "fileSize">;

type JobStore = { jobs: Map<string, Job>; sweeper?: NodeJS.Timeout };

const globalStore = globalThis as typeof globalThis & { __klipoJobs?: JobStore };
const store: JobStore = (globalStore.__klipoJobs ??= { jobs: new Map() });

export class TooManyJobsError extends Error {}

const removeJob = async (job: Job) => {
  job.child?.kill("SIGKILL");
  store.jobs.delete(job.id);
  await fs.rm(job.dir, { recursive: true, force: true });
};

const sweepExpiredJobs = () => {
  const now = Date.now();
  store.jobs.forEach((job) => {
    if (now - job.createdAt > config.jobTtlMs) void removeJob(job);
  });
};

store.sweeper ??= setInterval(sweepExpiredJobs, 60_000);
store.sweeper.unref?.();

export const toPublicJob = ({ id, status, stage, progress, error, fileName, fileSize }: Job): PublicJob => ({
  id,
  status,
  stage,
  progress,
  error,
  fileName,
  fileSize,
});

export const getJob = (id: string) => store.jobs.get(id);

const countRunningJobs = () => [...store.jobs.values()].filter((job) => job.status === "running").length;

export const createJob = async (stage: string) => {
  if (countRunningJobs() >= config.maxConcurrentJobs) {
    throw new TooManyJobsError("Şu an çok fazla işlem var, birazdan tekrar dene.");
  }
  const id = randomUUID();
  const dir = path.join(config.workDir, id);
  await fs.mkdir(dir, { recursive: true });
  const job: Job = { id, status: "running", stage, progress: null, dir, createdAt: Date.now() };
  store.jobs.set(id, job);
  return job;
};

export const completeJob = async (job: Job, filePath: string, fileName: string) => {
  const { size } = await fs.stat(filePath);
  Object.assign(job, { status: "done", stage: "Hazır", progress: 100, filePath, fileName, fileSize: size, child: undefined });
};

export const failJob = (job: Job, message: string) => {
  Object.assign(job, { status: "error", stage: "Hata", error: message, child: undefined });
};

export const runJob = (job: Job, work: () => Promise<void>) => {
  work().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Beklenmeyen bir hata oluştu.";
    failJob(job, message);
  });
};
