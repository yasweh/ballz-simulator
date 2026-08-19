import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fighterList, getFighter } from "@republic-rumble/content";
import { angleDelta, computeSteeringDirection, contactImpactDamage, rotateToward, simulateBattle } from "./engine.js";
import { BALANCE } from "./balance.js";
import { FixedSequenceRng } from "./rng.js";

const sequence = [0.1, 0.9, 0.3, 0.7, 0.2, 0.8, 0.4, 0.6] as const;
const battle = (overrides: Partial<Parameters<typeof simulateBattle>[0]> = {}) => ({
  fighterA: "prabowo", fighterB: "luhut", rng: new FixedSequenceRng(sequence),
  runId: "00000000-0000-4000-8000-000000000001", maxDurationSeconds: 25, ...overrides,
});
async function sourceFiles(directory: string): Promise<string[]> { const entries = await readdir(directory, { withFileTypes: true }); return (await Promise.all(entries.map(async (entry) => { const entryPath = path.join(directory, entry.name); return entry.isDirectory() ? sourceFiles(entryPath) : entry.isFile() && /\.[cm]?[tj]sx?$/.test(entry.name) ? [entryPath] : []; }))).flat(); }

describe("snapshot battle engine", () => {
  it("replays an injected fixed sequence identically without a seed", async () => {
    const first = await simulateBattle(battle());
    const second = await simulateBattle(battle());
    expect(second.resultHash).toBe(first.resultHash);
    expect(second.events).toEqual(first.events);
    expect(second.snapshots).toEqual(first.snapshots);
  });

  it("different fixed sequences can produce different event sequences", async () => {
    const first = await simulateBattle(battle());
    const second = await simulateBattle(battle({ rng: new FixedSequenceRng([0.91, 0.12, 0.77, 0.34]) }));
    expect(second.events).not.toEqual(first.events);
  });

  it("stores complete finite snapshots and always terminates", async () => {
    const replay = await simulateBattle(battle());
    expect(replay.durationSeconds).toBeLessThanOrEqual(25);
    expect(replay.events.at(-1)).toMatchObject({ type: "match_ended" });
    expect(replay.snapshots.length).toBeGreaterThan(10);
    for (const snapshot of replay.snapshots) {
      for (const fighter of snapshot.fighters) {
        expect([fighter.hp, fighter.maxHp, fighter.position.x, fighter.position.y, fighter.velocity.x, fighter.velocity.y, fighter.heading]).toSatisfy((values: number[]) => values.every(Number.isFinite));
      }
      for (const projectile of snapshot.projectiles) {
        expect([projectile.position.x, projectile.position.y, projectile.velocity.x, projectile.velocity.y, projectile.rotation]).toSatisfy((values: number[]) => values.every(Number.isFinite));
      }
    }
  });

  it("keeps every fighter inside the arena for the whole match, across many matchups", async () => {
    const pairs = [["megawati", "hasan-nasbi"], ["rudy-masud", "sjafrie"], ["puan", "bahlil"], ["haji-isam", "jokowi"], ["sufmi-dasco", "listyo-sigit"]] as const;
    for (const [fighterA, fighterB] of pairs) {
      const replay = await simulateBattle({ fighterA, fighterB, maxDurationSeconds: 30 });
      for (const snapshot of replay.snapshots) {
        for (const fighter of snapshot.fighters) {
          const radius = getFighter(fighter.id).stats.radius / 100;
          // Containment is a hard clamp, so a centre must always stay a full radius inside the walls.
          expect(Math.abs(fighter.position.x), `${fighter.id} x @ ${String(snapshot.time)}`).toBeLessThanOrEqual(BALANCE.arenaHalfWidth - radius + 0.0001);
          expect(Math.abs(fighter.position.y), `${fighter.id} y @ ${String(snapshot.time)}`).toBeLessThanOrEqual(BALANCE.arenaHalfHeight - radius + 0.0001);
        }
      }
    }
  });

  it("never overlaps continuously for more than 0.25 seconds", async () => {
    const replay = await simulateBattle(battle());
    expect(replay.metrics.longestContinuousOverlapSeconds).toBeLessThanOrEqual(0.25);
  });

  it("fires each fighter's single attack on a regular telegraphed cadence", async () => {
    const replay = await simulateBattle({ fighterA: "prabowo", fighterB: "hasan-nasbi", maxDurationSeconds: 30 });
    for (const id of ["prabowo", "hasan-nasbi"]) {
      const attack = getFighter(id).attack;
      const releases = replay.events.filter((event) => event.type === "attack_released" && event.fighterId === id);
      const windups = replay.events.filter((event) => event.type === "attack_windup" && event.fighterId === id);
      expect(releases.length).toBeGreaterThan(3);
      // Every release is preceded by a wind-up, so nothing ever lands without a telegraph.
      expect(windups.length).toBeGreaterThanOrEqual(releases.length);
      expect(new Set(releases.map((event) => (event.type === "attack_released" ? event.attackId : "")))).toEqual(new Set([attack.id]));

      const expected = attack.intervalSeconds + attack.windupSeconds;
      for (let index = 1; index < releases.length; index += 1) {
        const gap = (releases[index]?.time ?? 0) - (releases[index - 1]?.time ?? 0);
        expect(gap, `${id} gap ${String(gap)}`).toBeGreaterThan(expected - BALANCE.attackJitterSeconds - 0.05);
        expect(gap, `${id} gap ${String(gap)}`).toBeLessThan(expected + BALANCE.attackJitterSeconds + 0.05);
      }
    }
  });

  it("turns smoothly instead of snapping to a new direction", async () => {
    const replay = await simulateBattle({ fighterA: "megawati", fighterB: "hasan-nasbi", maxDurationSeconds: 25 });
    const perSnapshot = BALANCE.snapshotIntervalTicks / 60;
    for (const id of ["megawati", "hasan-nasbi"]) {
      const stats = getFighter(id).stats;
      // Charges and wall reflections are the only allowed instant heading changes, and both are rare,
      // so the vast majority of frames have to respect the turn-rate budget.
      const budget = (stats.turnRate + BALANCE.steeringTurnBonus) * perSnapshot * 1.02;
      const headings = replay.snapshots.map((snapshot) => snapshot.fighters.find((fighter) => fighter.id === id)?.heading ?? 0);
      const deltas = headings.slice(1).map((heading, index) => Math.abs(angleDelta(headings[index] ?? 0, heading)));
      expect(deltas.filter((delta) => delta <= budget).length / deltas.length, id).toBeGreaterThan(0.85);
    }
  });

  it("keeps fighters moving at a readable speed instead of crawling", async () => {
    const replay = await simulateBattle({ fighterA: "luhut", fighterB: "febrie", maxDurationSeconds: 25 });
    const speeds = replay.snapshots.flatMap((snapshot) => snapshot.fighters.filter((fighter) => fighter.hp > 0).map((fighter) => Math.hypot(fighter.velocity.x, fighter.velocity.y)));
    const median = [...speeds].sort((a, b) => a - b)[Math.floor(speeds.length / 2)] ?? 0;
    expect(median).toBeGreaterThan(3.4);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(BALANCE.maxFighterSpeed + 0.001);
    expect(replay.metrics.idleSeconds).toBeLessThan(replay.durationSeconds * 0.25);
  });

  it("does not let a defeated fighter start another attack", async () => {
    const replay = await simulateBattle({ fighterA: "rudy-masud", fighterB: "hasan-nasbi", maxDurationSeconds: 45 });
    const defeatedAt = new Map<string, number>();
    for (const event of replay.events) {
      if (event.type === "fighter_defeated") defeatedAt.set(event.fighterId, event.tick);
      if (event.type === "attack_windup" || event.type === "attack_released") expect(defeatedAt.get(event.fighterId)).toBeUndefined();
    }
  });

  it("resolves each projectile behavior: mines arm, discs orbit, homing curves, boomerangs come back", async () => {
    const mines = await simulateBattle({ fighterA: "listyo-sigit", fighterB: "hasan-nasbi", maxDurationSeconds: 25 });
    const mineStates = mines.snapshots.flatMap((snapshot) => snapshot.projectiles.filter((projectile) => projectile.behavior === "mine"));
    expect(mineStates.some((projectile) => !projectile.armed)).toBe(true);
    expect(mineStates.some((projectile) => projectile.armed && Math.hypot(projectile.velocity.x, projectile.velocity.y) < 0.001)).toBe(true);

    const orbit = await simulateBattle({ fighterA: "sjafrie", fighterB: "hasan-nasbi", maxDurationSeconds: 25 });
    const orbitRadius = (getFighter("sjafrie").attack.orbitRadius ?? 0) / 100;
    for (const snapshot of orbit.snapshots) {
      const owner = snapshot.fighters.find((fighter) => fighter.id === "sjafrie");
      for (const disc of snapshot.projectiles.filter((projectile) => projectile.behavior === "orbit")) {
        expect(Math.abs(Math.hypot(disc.position.x - (owner?.position.x ?? 0), disc.position.y - (owner?.position.y ?? 0)) - orbitRadius)).toBeLessThan(0.35);
      }
    }

    const homing = await simulateBattle({ fighterA: "jokowi", fighterB: "hasan-nasbi", maxDurationSeconds: 25 });
    const tracks = new Map<number, number[]>();
    for (const snapshot of homing.snapshots) for (const projectile of snapshot.projectiles.filter((entry) => entry.behavior === "homing")) {
      tracks.set(projectile.id, [...(tracks.get(projectile.id) ?? []), projectile.rotation]);
    }
    expect([...tracks.values()].some((angles) => angles.length > 2 && Math.abs(angleDelta(angles[0] ?? 0, angles.at(-1) ?? 0)) > 0.05)).toBe(true);

    const boomerang = await simulateBattle({ fighterA: "sudewo", fighterB: "hasan-nasbi", maxDurationSeconds: 25 });
    const distances = new Map<number, number[]>();
    for (const snapshot of boomerang.snapshots) {
      const owner = snapshot.fighters.find((fighter) => fighter.id === "sudewo");
      for (const projectile of snapshot.projectiles.filter((entry) => entry.behavior === "boomerang")) {
        const distance = Math.hypot(projectile.position.x - (owner?.position.x ?? 0), projectile.position.y - (owner?.position.y ?? 0));
        distances.set(projectile.id, [...(distances.get(projectile.id) ?? []), distance]);
      }
    }
    expect([...distances.values()].some((series) => series.length > 3 && (series.at(-1) ?? 0) < Math.max(...series) - 0.4)).toBe(true);
  });

  it("emits shockwave pulses and charges with matching damage events", async () => {
    const pulses = await simulateBattle({ fighterA: "puan", fighterB: "sufmi-dasco", maxDurationSeconds: 30 });
    expect(pulses.events.filter((event) => event.type === "shockwave").length).toBeGreaterThan(2);
    expect(pulses.events.some((event) => event.type === "damage" && event.cause === "shockwave")).toBe(true);
    expect(pulses.events.filter((event) => event.type === "shockwave" && event.fighterId === "sufmi-dasco" && event.pulseIndex === 2).length).toBeGreaterThan(0);

    const charge = await simulateBattle({ fighterA: "megawati", fighterB: "sjafrie", maxDurationSeconds: 30 });
    expect(charge.events.filter((event) => event.type === "charge").length).toBeGreaterThan(1);
    expect(charge.events.some((event) => event.type === "damage" && event.cause === "charge")).toBe(true);
  });

  it("gives every fighter exactly one attack with complete visual and sound mappings", () => {
    expect(fighterList.length).toBeGreaterThanOrEqual(15);
    for (const fighter of fighterList) {
      const { visual } = fighter.attack;
      expect(visual.visualAssetId).toBeTruthy();
      expect(visual.placeholderRendererId).toBeTruthy();
      expect(visual.trailEffectId).toBeTruthy();
      expect(visual.impactEffectId).toBeTruthy();
      expect(visual.wallImpactEffectId).toBeTruthy();
      expect(visual.soundFamilyId).toBeTruthy();
      expect(visual.signatureSoundId).toBeTruthy();
      expect(fighter.portrait.stateAssets).toBeDefined();
      expect(fighter.tagline.length).toBeGreaterThan(0);
    }
    // The roster only reads as varied if the shape/behavior pairs actually differ.
    expect(new Set(fighterList.map((fighter) => `${fighter.attack.shape}:${fighter.attack.behavior}`)).size).toBeGreaterThanOrEqual(12);
    expect(new Set(fighterList.map((fighter) => fighter.attack.id)).size).toBe(fighterList.length);
  });

  it("requires shape-specific parameters to be present on the attacks that need them", () => {
    for (const { attack } of fighterList) {
      if (attack.shape === "spread") expect(attack.spreadRadians).toBeGreaterThan(0);
      if (attack.shape === "stream" || attack.shape === "mine-line") expect(attack.burstIntervalSeconds).toBeGreaterThan(0);
      if (attack.shape === "shockwave" || attack.shape === "charge") expect(attack.blastRadius).toBeGreaterThan(0);
      if (attack.shape === "charge") { expect(attack.chargeSpeed).toBeGreaterThan(0); expect(attack.chargeSeconds).toBeGreaterThan(0); }
      if (attack.behavior === "homing") expect(attack.homingTurnRate).toBeGreaterThan(0);
      if (attack.behavior === "boomerang") expect(attack.returnAfterSeconds).toBeGreaterThan(0);
      if (attack.behavior === "orbit") { expect(attack.orbitRadius).toBeGreaterThan(0); expect(attack.orbitAngularSpeed).toBeGreaterThan(0); }
      if (attack.behavior === "mine") expect(attack.armDelaySeconds).toBeGreaterThan(0);
      // Only travelling shapes need a launch speed.
      if (attack.shape !== "shockwave" && attack.shape !== "charge" && attack.behavior !== "orbit") expect(attack.speed).toBeGreaterThan(0);
    }
  });

  it("steers towards a preferred range and away from walls", () => {
    expect(computeSteeringDirection({ x: 0, y: 0 }, { x: 1, y: 0 }, 4.3, 1).x).toBeLessThan(0);
    expect(computeSteeringDirection({ x: 0, y: 0 }, { x: 6, y: 0 }, 2, 1).x).toBeGreaterThan(0);
    expect(Math.abs(computeSteeringDirection({ x: 0, y: 0 }, { x: 3, y: 0 }, 3, 1).x)).toBeLessThan(0.2);
    expect(computeSteeringDirection({ x: 7.9, y: 0 }, { x: 8, y: 0 }, 0.1, 1).x).toBeLessThan(0);
  });

  it("rotates by the shortest arc and respects the step limit", () => {
    expect(angleDelta(3.1, -3.1)).toBeCloseTo(Math.PI * 2 - 6.2, 5);
    expect(rotateToward(0, 3, 0.5)).toBeCloseTo(0.5, 6);
    expect(rotateToward(0, -3, 0.5)).toBeCloseTo(-0.5, 6);
    expect(rotateToward(0, 0.2, 0.5)).toBeCloseTo(0.2, 6);
    expect(contactImpactDamage(10, 0.4)).toBe(0);
    expect(contactImpactDamage(1, 0)).toBe(0);
    expect(contactImpactDamage(100, 0)).toBeLessThanOrEqual(BALANCE.contactDamageMaximum);
  });

  it("contains no direct ambient random call in project source", async () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
    const files = (await sourceFiles(root)).filter((file) => !file.includes(`${path.sep}node_modules${path.sep}`) && !file.includes(`${path.sep}dist${path.sep}`));
    const forbidden = new RegExp(`${["Math", "random"].join("\\.")}\\s*\\(`);
    for (const file of files) expect(await readFile(file, "utf8"), file).not.toMatch(forbidden);
  });
});
