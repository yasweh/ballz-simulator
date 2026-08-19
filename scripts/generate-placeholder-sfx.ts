import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fighterList } from "../packages/content/src/index.js";

const SAMPLE_RATE = 44_100;
const OUTPUT = path.resolve("assets/sfx/generated");
const MANIFEST = path.resolve("assets/sfx/sfx-manifest.json");
const baseFamilies = [
  // Engine-wide cues.
  "attack-windup", "wall-bounce", "fighter-collision", "projectile-wall-ricochet",
  "light-impact", "heavy-impact", "light-projectile-launch", "heavy-projectile-launch",
  "victory", "defeat", "match-start", "round-sting",
  // Behavior cues.
  "mine-arm", "boomerang-return", "orbit-hum", "shockwave-burst", "charge-impact", "homing-lock",
  // Material and character cues.
  "paper-flutter", "file-impact", "coal-impact", "fuel-splash", "speech-bubble-pop", "gavel-slam",
  "vehicle-approach", "vehicle-impact", "earth-wall", "water-wave", "wind-gust", "fire-explosion",
  "burning", "status-applied", "shield-hit", "crate-drop",
] as const;
const families = [...new Set([...baseFamilies, ...fighterList.map((fighter) => fighter.attack.visual.soundFamilyId)])];
const frequent = new Set(["light-projectile-launch", "light-impact", "projectile-wall-ricochet", "fighter-collision", "wall-bounce", "attack-windup"]);

function hash(text: string): number { let value = 0x811c9dc5; for (const character of text) value = Math.imul(value ^ character.charCodeAt(0), 0x01000193) >>> 0; return value || 1; }
function oscillator(type: "sine" | "square" | "noise", phase: number, state: { value: number }): number {
  if (type === "sine") return Math.sin(phase * Math.PI * 2);
  if (type === "square") return Math.sin(phase * Math.PI * 2) >= 0 ? 1 : -1;
  state.value ^= state.value << 13; state.value ^= state.value >>> 17; state.value ^= state.value << 5; return ((state.value >>> 0) / 2_147_483_648) - 1;
}
function generate(id: string, variation: number): Int16Array {
  const identity = hash(`${id}:${variation}`); const heavy = /heavy|wall|coal|gavel|ultimate|vehicle|earth/.test(id); const airy = /wind|paper|flutter|water|fuel/.test(id); const duration = /ultimate|victory|defeat/.test(id) ? 0.82 : heavy ? 0.48 : 0.31; const samples = new Float32Array(Math.floor(duration * SAMPLE_RATE)); const noiseState = { value: identity }; const base = 115 + identity % 390 + variation * 23;
  for (let index = 0; index < samples.length; index += 1) { const t = index / SAMPLE_RATE; const progress = index / samples.length; const attack = Math.min(1, t / 0.008); const envelope = attack * Math.pow(1 - progress, heavy ? 2.1 : 3.2); const sweep = base * (1.8 - progress * (heavy ? 1.25 : 0.65)); const body = oscillator("sine", t * sweep, noiseState) * (heavy ? 0.72 : 0.5); const resonance = oscillator("sine", t * sweep * 2.71, noiseState) * 0.17; const texture = oscillator("noise", t, noiseState) * (airy ? 0.42 : heavy ? 0.18 : 0.1) * Math.pow(1 - progress, 4); const click = index < SAMPLE_RATE * 0.018 ? oscillator("square", t * 1800, noiseState) * 0.12 : 0; samples[index] = (body + resonance + texture + click) * envelope; }
  let peak = 0; for (const sample of samples) peak = Math.max(peak, Math.abs(sample)); const gain = peak === 0 ? 0 : 0.84 / peak; const pcm = new Int16Array(samples.length); for (let index = 0; index < samples.length; index += 1) pcm[index] = Math.round(Math.max(-0.84, Math.min(0.84, (samples[index] ?? 0) * gain)) * 32767); return pcm;
}
function wav(pcm: Int16Array): Buffer { const dataBytes = pcm.length * 2; const output = Buffer.alloc(44 + dataBytes); output.write("RIFF", 0); output.writeUInt32LE(36 + dataBytes, 4); output.write("WAVE", 8); output.write("fmt ", 12); output.writeUInt32LE(16, 16); output.writeUInt16LE(1, 20); output.writeUInt16LE(1, 22); output.writeUInt32LE(SAMPLE_RATE, 24); output.writeUInt32LE(SAMPLE_RATE * 2, 28); output.writeUInt16LE(2, 32); output.writeUInt16LE(16, 34); output.write("data", 36); output.writeUInt32LE(dataBytes, 40); for (let index = 0; index < pcm.length; index += 1) output.writeInt16LE(pcm[index] ?? 0, 44 + index * 2); return output; }

async function main(): Promise<void> {
  await mkdir(OUTPUT, { recursive: true }); const manifest: { version: number; sampleRate: number; generated: true; families: Record<string, string[]>; signatures: Record<string, string> } = { version: 1, sampleRate: SAMPLE_RATE, generated: true, families: {}, signatures: {} };
  for (const family of families) { const count = frequent.has(family) ? 2 : 1; const files: string[] = []; for (let variation = 0; variation < count; variation += 1) { const filename = `${family}-${variation + 1}.wav`; await writeFile(path.join(OUTPUT, filename), wav(generate(family, variation))); files.push(`sfx/generated/${filename}`); } manifest.families[family] = files; }
  for (const fighter of fighterList) { const id = fighter.attack.visual.signatureSoundId; const filename = `${id}.wav`; if (manifest.signatures[id] === undefined) { await writeFile(path.join(OUTPUT, filename), wav(generate(id, 0))); manifest.signatures[id] = `sfx/generated/${filename}`; } }
  await mkdir(path.dirname(MANIFEST), { recursive: true }); await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, "utf8"); process.stdout.write(`Generated ${Object.keys(manifest.families).length} families and ${Object.keys(manifest.signatures).length} signature sounds.\n`);
}
void main();
