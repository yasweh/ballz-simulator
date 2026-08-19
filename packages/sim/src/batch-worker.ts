import { parentPort, workerData } from "node:worker_threads";
import { selectTopBattles, toCandidate, type BatchCandidate } from "./batch-ranking.js";
import { simulateBattle } from "./engine.js";

interface Input { fighterA: string; fighterB: string; count: number; }
interface Output { candidates: BatchCandidate[]; winnerCounts: Record<string, number>; completed: number; rejectedForOverlap: number; }

async function run(input: Input): Promise<Output> {
  let candidates: BatchCandidate[] = []; const winnerCounts: Record<string, number> = {}; let rejectedForOverlap = 0;
  for (let index = 0; index < input.count; index += 1) {
    const replay = await simulateBattle({ fighterA: input.fighterA, fighterB: input.fighterB }); winnerCounts[replay.winner] = (winnerCounts[replay.winner] ?? 0) + 1;
    if (replay.metrics.longestContinuousOverlapSeconds > 0.25) rejectedForOverlap += 1; else candidates.push(toCandidate(replay, input.fighterA, input.fighterB));
    if (candidates.length > 30) candidates = selectTopBattles(candidates, 15).map(({ hpDifference, dramaScore, replay: selected }) => ({ hpDifference, dramaScore, replay: selected }));
  }
  return { candidates, winnerCounts, completed: input.count, rejectedForOverlap };
}

if (parentPort === null) throw new Error("Batch worker must run inside worker_threads");
run(workerData as Input).then((result) => parentPort?.postMessage({ ok: true, result })).catch((error: unknown) => parentPort?.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) }));
