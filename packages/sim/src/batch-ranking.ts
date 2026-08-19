import type { BattleReplay, RankedBattle } from "./types.js";

export interface BatchCandidate { hpDifference: number; dramaScore: number; replay: BattleReplay; }

export function calculateDramaScore(replay: BattleReplay, fighterA: string, fighterB: string): number {
  const a = replay.remainingHp[fighterA] ?? 0; const b = replay.remainingHp[fighterB] ?? 0; const gap = Math.abs(a - b); const metrics = replay.metrics;
  const closeFinish = Math.max(0, 260 - gap) * 0.18;
  const durationFit = replay.durationSeconds < 18 ? -(18 - replay.durationSeconds) * 4 : replay.durationSeconds > 42 ? -(replay.durationSeconds - 42) * 3 : 18 - Math.abs(30 - replay.durationSeconds) * 0.5;
  // Every fighter now owns exactly one attack, so variety comes from how often it connects and how
  // the match swings, not from how many different skills were seen.
  const connection = metrics.projectileHits * 1.4 + metrics.shockwaveHits * 3 + metrics.chargeHits * 6;
  const activity = metrics.leadChanges * 8 + metrics.nearDeathMoments * 4 + connection + metrics.projectileRicochets * 1.1 + metrics.wallBounces * 0.9 + metrics.fighterCollisions * 0.6;
  const readability = Math.min(14, metrics.averageFighterSeparation * 2.2) - metrics.idleSeconds * 2 - metrics.longestContinuousOverlapSeconds * 80;
  return Number((closeFinish + durationFit + activity + readability).toFixed(4));
}

export function toCandidate(replay: BattleReplay, fighterA: string, fighterB: string): BatchCandidate {
  const firstHp = replay.remainingHp[fighterA]; const secondHp = replay.remainingHp[fighterB];
  if (firstHp === undefined || secondHp === undefined) throw new Error("Replay does not contain HP for both fighters");
  return { hpDifference: Number(Math.abs(firstHp - secondHp).toFixed(4)), dramaScore: calculateDramaScore(replay, fighterA, fighterB), replay };
}

export function compareCandidates(left: BatchCandidate, right: BatchCandidate): number {
  return left.hpDifference - right.hpDifference || right.dramaScore - left.dramaScore || right.replay.durationSeconds - left.replay.durationSeconds || left.replay.runId.localeCompare(right.replay.runId);
}

export function selectTopBattles(candidates: BatchCandidate[], limit = 5): RankedBattle[] {
  const selected: BatchCandidate[] = []; const fingerprints = new Set<string>();
  for (const candidate of [...candidates].sort(compareCandidates)) {
    if (candidate.replay.metrics.longestContinuousOverlapSeconds > 0.25 || fingerprints.has(candidate.replay.replayFingerprint)) continue;
    selected.push(candidate); fingerprints.add(candidate.replay.replayFingerprint); if (selected.length >= limit) break;
  }
  return selected.map((candidate, index) => ({ rank: index + 1, hpDifference: candidate.hpDifference, dramaScore: candidate.dramaScore, replay: candidate.replay }));
}
