import { spawn, type ChildProcess } from "node:child_process";

type RunOptions = {
  onLine?: (line: string) => void;
  onSpawn?: (child: ChildProcess) => void;
  timeoutMs?: number;
  cwd?: string;
};

export type RunResult = { stdout: string; stderr: string };

export class ProcessError extends Error {
  constructor(message: string, public readonly stderr: string) {
    super(message);
  }
}

const splitLines = (onLine?: (line: string) => void) => {
  let buffer = "";
  return (chunk: Buffer) => {
    if (!onLine) return;
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n|\r/);
    buffer = lines.pop() ?? "";
    lines.filter(Boolean).forEach(onLine);
  };
};

export const run = (command: string, args: string[], options: RunOptions = {}) =>
  new Promise<RunResult>((resolve, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: process.env });
    options.onSpawn?.(child);

    let stdout = "";
    let stderr = "";
    const forwardLine = splitLines(options.onLine);

    const timer = options.timeoutMs
      ? setTimeout(() => child.kill("SIGKILL"), options.timeoutMs)
      : undefined;

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
      forwardLine(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-20_000);
      forwardLine(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new ProcessError(`${command} çalıştırılamadı: ${error.message}`, stderr));
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) return resolve({ stdout, stderr });
      const reason = signal ? `sinyal ${signal}` : `kod ${code}`;
      reject(new ProcessError(`${command} hata verdi (${reason})`, stderr));
    });
  });
