import { describe, expect, it } from "vitest";
import { runBattleBatch } from "./batch.js";

describe("worker-thread battle batches", () => {
  it("uses unique runIds and ranks the top five by the smallest HP gap", async () => { const result = await runBattleBatch({ fighterA: "prabowo", fighterB: "luhut", battleCount: 12, workerCount: 2 }); expect(result.battleCount).toBe(12); expect(result.workerCount).toBe(2); expect(result.topBattles.length).toBeGreaterThan(0); expect(result.topBattles.length).toBeLessThanOrEqual(5); expect(result.topBattles.map((battle) => battle.rank)).toEqual(result.topBattles.map((_, index) => index + 1)); expect(result.topBattles.map((battle) => battle.hpDifference)).toEqual([...result.topBattles.map((battle) => battle.hpDifference)].sort((a, b) => a - b)); expect(new Set(result.topBattles.map((battle) => battle.replay.runId)).size).toBe(result.topBattles.length); expect(Object.values(result.winnerCounts).reduce((sum, wins) => sum + wins, 0)).toBe(12); expect(result.topBattles.every((battle) => battle.replay.snapshots.length > 0)).toBe(true); });
});
