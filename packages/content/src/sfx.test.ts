import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fighterList } from "./fighters.js";

interface Manifest { families: Record<string, string[]>; signatures: Record<string, string>; }
const root = path.resolve(import.meta.dirname, "../../..");

describe("procedural SFX assets", () => {
  it("contains valid non-clipping PCM WAV files and all skill mappings", async () => {
    const manifest = JSON.parse(await readFile(path.join(root, "assets/sfx/sfx-manifest.json"), "utf8")) as Manifest;
    expect(Object.keys(manifest.families).length).toBeGreaterThanOrEqual(30);
    for (const fighter of fighterList) {
      expect(manifest.families[fighter.attack.visual.soundFamilyId]?.length).toBeGreaterThan(0);
      expect(manifest.signatures[fighter.attack.visual.signatureSoundId]).toBeTruthy();
    }
    // Cues the engine emits directly, independent of any fighter.
    for (const family of ["attack-windup", "wall-bounce", "fighter-collision", "projectile-wall-ricochet", "light-impact", "mine-arm", "boomerang-return"]) {
      expect(manifest.families[family]?.length, family).toBeGreaterThan(0);
    }
    const samplePaths = [...Object.values(manifest.families).flat(), ...Object.values(manifest.signatures)].slice(0, 16);
    for (const relative of samplePaths) {
      const buffer = await readFile(path.join(root, "assets", relative));
      expect(buffer.toString("ascii", 0, 4)).toBe("RIFF"); expect(buffer.toString("ascii", 8, 12)).toBe("WAVE"); expect(buffer.readUInt16LE(20)).toBe(1); expect(buffer.readUInt16LE(34)).toBe(16);
      let peak = 0; for (let offset = 44; offset + 1 < buffer.length; offset += 2) peak = Math.max(peak, Math.abs(buffer.readInt16LE(offset)));
      expect(peak).toBeLessThanOrEqual(Math.round(32767 * 0.84));
    }
  });
});
