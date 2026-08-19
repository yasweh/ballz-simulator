import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import type { BattleReplay } from "@republic-rumble/sim";
import type { SfxManifest, VideoProps } from "./video";

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, "../../..");
function option(name: string, fallback?: string): string { const args = process.argv.slice(2); const index = args.indexOf(`--${name}`); const value = index >= 0 ? args[index + 1] : fallback; if (value === undefined || value.startsWith("--")) throw new Error(`Missing --${name}`); return value; }
async function main(): Promise<void> {
  const inputOption = option("input"); const outputOption = option("output", `renders/rumble-${Date.now()}.mp4`); const input = path.isAbsolute(inputOption) ? inputOption : path.resolve(WORKSPACE_ROOT, inputOption); const output = path.isAbsolute(outputOption) ? outputOption : path.resolve(WORKSPACE_ROOT, outputOption);
  const replay = JSON.parse(await readFile(input, "utf8")) as BattleReplay; const sfxManifest = JSON.parse(await readFile(path.resolve(WORKSPACE_ROOT, "assets/sfx/sfx-manifest.json"), "utf8")) as SfxManifest; const inputProps: VideoProps = { replay, sfxManifest }; const remotionProps = inputProps as unknown as Record<string, unknown>;
  await mkdir(path.dirname(output), { recursive: true }); const serveUrl = await bundle({ entryPoint: path.resolve(WORKSPACE_ROOT, "apps/renderer/src/index.ts"), publicDir: path.resolve(WORKSPACE_ROOT, "assets"), webpackOverride: (configuration) => ({ ...configuration, resolve: { ...configuration.resolve, extensionAlias: { ...configuration.resolve?.extensionAlias, ".js": [".ts", ".tsx", ".js"] } } }) }); const composition = await selectComposition({ serveUrl, id: "RumbleReplay", inputProps: remotionProps }); await renderMedia({ composition, serveUrl, codec: "h264", audioCodec: "aac", outputLocation: output, inputProps: remotionProps }); process.stdout.write(`Rendered ${output}\n`);
}
main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`); process.exitCode = 1; });
