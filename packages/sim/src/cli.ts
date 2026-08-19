import { simulateBattle } from "./engine.js";
function read(args: string[], name: string): string { const index = args.indexOf(`--${name}`); const value = index >= 0 ? args[index + 1] : undefined; if (value === undefined || value.startsWith("--")) throw new Error(`Missing required option --${name}`); return value; }
async function main(): Promise<void> { const args = process.argv.slice(2); const replay = await simulateBattle({ fighterA: read(args, "fighter-a"), fighterB: read(args, "fighter-b") }); process.stdout.write(`${JSON.stringify(replay, null, 2)}\n`); }
main().catch((error: unknown) => { process.stderr.write(`Simulation failed: ${error instanceof Error ? error.message : String(error)}\n`); process.exitCode = 1; });
