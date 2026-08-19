import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { getFighter } from "@republic-rumble/content";
import { selectTopBattles, type BatchCandidate } from "./batch-ranking.js";
import type { BatchSimulationOptions, BatchSimulationResult } from "./types.js";

const MAX_BATCH_SIZE = 10_000; const MAX_WORKERS = 8;
interface WorkerResult { candidates: BatchCandidate[]; winnerCounts: Record<string, number>; completed: number; rejectedForOverlap: number; }
type WorkerResponse = { ok: true; result: WorkerResult } | { ok: false; error: string };

function validate(options: BatchSimulationOptions): void {
  getFighter(options.fighterA); getFighter(options.fighterB); if (options.fighterA === options.fighterB) throw new Error("Pilih dua karakter yang berbeda");
  if (!Number.isSafeInteger(options.battleCount) || options.battleCount < 1 || options.battleCount > MAX_BATCH_SIZE) throw new Error(`Jumlah simulasi harus antara 1 dan ${MAX_BATCH_SIZE}`);
  if (options.workerCount !== undefined && (!Number.isSafeInteger(options.workerCount) || options.workerCount < 1 || options.workerCount > MAX_WORKERS)) throw new Error(`Jumlah worker harus antara 1 dan ${MAX_WORKERS}`);
}
function entry(): URL { return new URL(`./batch-worker.${import.meta.url.endsWith(".ts") ? "ts" : "js"}`, import.meta.url); }
function execute(fighterA: string, fighterB: string, count: number): Promise<WorkerResult> {
  return new Promise((resolve, reject) => { const worker = new Worker(entry(), { execArgv: import.meta.url.endsWith(".ts") ? ["--import", "tsx"] : [], workerData: { fighterA, fighterB, count } }); worker.once("message", (message: WorkerResponse) => message.ok ? resolve(message.result) : reject(new Error(message.error))); worker.once("error", reject); worker.once("exit", (code) => { if (code !== 0) reject(new Error(`Simulation worker stopped with exit code ${code}`)); }); });
}

export async function runBattleBatch(options: BatchSimulationOptions): Promise<BatchSimulationResult> {
  validate(options); const started = performance.now(); const workerCount = Math.min(options.workerCount ?? Math.max(1, availableParallelism() - 1), options.battleCount, MAX_WORKERS); const counts = Array.from({ length: workerCount }, (_, index) => Math.floor(options.battleCount / workerCount) + (index < options.battleCount % workerCount ? 1 : 0)); const results = await Promise.all(counts.map((count) => execute(options.fighterA, options.fighterB, count)));
  const winnerCounts: Record<string, number> = { [options.fighterA]: 0, [options.fighterB]: 0 }; const candidates: BatchCandidate[] = []; let completed = 0; let rejectedForOverlap = 0;
  for (const result of results) { completed += result.completed; rejectedForOverlap += result.rejectedForOverlap; candidates.push(...result.candidates); for (const [id, wins] of Object.entries(result.winnerCounts)) winnerCounts[id] = (winnerCounts[id] ?? 0) + wins; }
  if (completed !== options.battleCount) throw new Error(`Batch tidak lengkap: ${completed}/${options.battleCount}`);
  return { fighterA: options.fighterA, fighterB: options.fighterB, battleCount: options.battleCount, workerCount, elapsedMilliseconds: Number((performance.now() - started).toFixed(2)), winnerCounts, rejectedForOverlap, topBattles: selectTopBattles(candidates) };
}
