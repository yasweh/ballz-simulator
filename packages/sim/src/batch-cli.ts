import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runBattleBatch } from "./batch.js";
const WORKSPACE_ROOT = path.resolve(import.meta.dirname, "../../..");

function required(args: string[], name: string): string { const index = args.indexOf(`--${name}`); const value = index >= 0 ? args[index + 1] : undefined; if (value === undefined || value.startsWith("--")) throw new Error(`Missing required option --${name}`); return value; }
function optional(args: string[], name: string): string | undefined { const index = args.indexOf(`--${name}`); const value = index >= 0 ? args[index + 1] : undefined; return value === undefined || value.startsWith("--") ? undefined : value; }
async function main(): Promise<void> {
  const args = process.argv.slice(2); const runsText = required(args, "runs"); const runs = Number(runsText); if (!Number.isSafeInteger(runs)) throw new Error(`--runs must be an integer, received '${runsText}'`);
  const result = await runBattleBatch({ fighterA: required(args, "fighter-a"), fighterB: required(args, "fighter-b"), battleCount: runs }); const output = optional(args, "output");
  const outputDirectory = output === undefined ? undefined : path.isAbsolute(output) ? output : path.resolve(WORKSPACE_ROOT, output); if (outputDirectory !== undefined) { await mkdir(outputDirectory, { recursive: true }); await Promise.all(result.topBattles.map((battle) => writeFile(path.join(outputDirectory, `replay-${battle.rank}-${battle.replay.runId}.json`), `${JSON.stringify(battle.replay, null, 2)}\n`, "utf8"))); }
  process.stdout.write(`${JSON.stringify({ ...result, topBattles: result.topBattles.map((battle) => ({ rank: battle.rank, hpDifference: battle.hpDifference, dramaScore: battle.dramaScore, runId: battle.replay.runId, winner: battle.replay.winner, resultHash: battle.replay.resultHash, replayFile: outputDirectory === undefined ? undefined : path.join(outputDirectory, `replay-${battle.rank}-${battle.replay.runId}.json`) })) }, null, 2)}\n`);
}
main().catch((error: unknown) => { process.stderr.write(`Batch failed: ${error instanceof Error ? error.message : String(error)}\n`); process.exitCode = 1; });
