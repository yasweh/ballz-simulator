import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fighterList } from "../packages/content/src/index.js";
import { simulateBattle } from "../packages/sim/src/engine.js";

const RUNS_PER_MATCHUP = 3;
async function main(): Promise<void> {
  const rows: string[] = []; let battles = 0; let rejected = 0;
  for (let left = 0; left < fighterList.length; left += 1) for (let right = left + 1; right < fighterList.length; right += 1) {
    const a = fighterList[left]; const b = fighterList[right]; if (a === undefined || b === undefined) continue; const wins: Record<string, number> = { [a.id]: 0, [b.id]: 0 }; let duration = 0; let hpGap = 0; let overlap = 0;
    for (let run = 0; run < RUNS_PER_MATCHUP; run += 1) { const replay = await simulateBattle({ fighterA: a.id, fighterB: b.id, maxDurationSeconds: 25 }); wins[replay.winner] = (wins[replay.winner] ?? 0) + 1; duration += replay.durationSeconds; hpGap += Math.abs((replay.remainingHp[a.id] ?? 0) - (replay.remainingHp[b.id] ?? 0)); if (replay.metrics.longestContinuousOverlapSeconds > 0.25) { overlap += 1; rejected += 1; } battles += 1; }
    rows.push(`| ${a.displayName} | ${b.displayName} | ${wins[a.id]}–${wins[b.id]} | ${(duration / RUNS_PER_MATCHUP).toFixed(1)}s | ${(hpGap / RUNS_PER_MATCHUP).toFixed(1)} | ${overlap} |`);
  }
  const report = `# Balance Report\n\nGenerated from ${battles} headless battles (${RUNS_PER_MATCHUP} per matchup) using production crypto randomness. This is a smoke-level balance sample, not statistical tuning evidence.\n\n- Roster: ${fighterList.length} fighters\n- Matchups: ${rows.length}\n- Rejected for overlap > 0.25s: ${rejected}\n\n| Fighter A | Fighter B | Wins A–B | Avg duration | Avg final HP gap | Overlap rejects |\n|---|---|---:|---:|---:|---:|\n${rows.join("\n")}\n`;
  const output = path.resolve("docs/BALANCE_REPORT.md"); await mkdir(path.dirname(output), { recursive: true }); await writeFile(output, report, "utf8"); process.stdout.write(`Wrote ${output}\n`);
}
void main();
