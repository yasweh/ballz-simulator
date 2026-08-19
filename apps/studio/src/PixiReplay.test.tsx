// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BattleReplay } from "@republic-rumble/sim";

const pixiState = vi.hoisted(() => ({ applications: [] as Array<{ initialized: boolean; destroyed: boolean }> }));
vi.mock("pixi.js", () => {
  class MockContainer {
    public x = 0; public y = 0; public visible = true; public alpha = 1; public rotation = 0;
    public zIndex = 0; public sortableChildren = false; public label = ""; public children: MockContainer[] = [];
    public addChild(...children: MockContainer[]): void { this.children.push(...children); }
    public destroy(): void {}
  }
  class MockGraphics extends MockContainer {
    public tint = 0xffffff;
    public circle(): this { return this; } public ellipse(): this { return this; } public rect(): this { return this; }
    public poly(): this { return this; } public fill(): this { return this; } public stroke(): this { return this; }
    public roundRect(): this { return this; } public clear(): this { return this; } public moveTo(): this { return this; }
    public lineTo(): this { return this; } public bezierCurveTo(): this { return this; }
  }
  class MockText extends MockContainer {
    public anchor = { set: (_value: number): void => {} }; public text: string;
    public constructor(options: { text: string }) { super(); this.text = options.text; }
  }
  class MockApplication {
    public initialized = false; public destroyed = false; public canvas = document.createElement("canvas");
    public screen = { width: 640, height: 960 }; public stage = new MockContainer();
    public ticker = { add: (_callback: unknown): void => {}, remove: (_callback: unknown): void => {} };
    public constructor() { pixiState.applications.push(this); }
    public async init(): Promise<void> { await Promise.resolve(); this.initialized = true; }
    public destroy(): void { if (!this.initialized) throw new Error("destroyed before init"); this.destroyed = true; this.canvas.remove(); }
  }
  return { Application: MockApplication, Container: MockContainer, Graphics: MockGraphics, Text: MockText };
});

import PixiReplay, { clampDisplayedHp, windupProgress } from "./PixiReplay.js";
import { App } from "./App.js";
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const metrics = {
  durationSeconds: 1, ticks: 60, totalDamage: 100, attacksLaunched: 1, projectileHits: 1, shockwaveHits: 0,
  chargeHits: 0, projectileRicochets: 0, wallBounces: 0, fighterCollisions: 0,
  averageFighterSeparation: 4, longestContinuousOverlapSeconds: 0, leadChanges: 1,
  nearDeathMoments: 0, idleSeconds: 0,
};
const fighter = (id: string, hp: number, maxHp: number, x: number) => ({ id, hp, maxHp, position: { x, y: 0 }, velocity: { x: 0, y: 0 }, heading: 0, windupRemaining: 0, actionState: "idle" as const });
const replay: BattleReplay = {
  runId: "00000000-0000-4000-8000-000000000001", engineVersion: "test",
  configurationHashes: { arena: "a", fighterA: "b", fighterB: "c" }, winner: "prabowo",
  remainingHp: { prabowo: 10, luhut: 0 }, durationSeconds: 1, events: [], visualEvents: [], soundEvents: [], metrics,
  snapshots: [{ tick: 0, time: 0, fighters: [fighter("prabowo", 1240, 1240, -4), fighter("luhut", 1120, 1120, 4)], projectiles: [], arena: { halfWidth: 8, halfHeight: 13 } }],
  replayFingerprint: "fingerprint", resultHash: "strict-mode-replay",
};

afterEach(() => { pixiState.applications.length = 0; document.body.replaceChildren(); });
describe("Pixi snapshot replay", () => {
  it("clamps numeric HP and survives StrictMode async lifecycle", async () => {
    expect(clampDisplayedHp(-44, 100)).toBe(0); expect(clampDisplayedHp(144, 100)).toBe(100);
    expect(windupProgress(0.5, 0.5)).toBe(0); expect(windupProgress(0, 0.5)).toBe(1); expect(windupProgress(0.25, 0.5)).toBeCloseTo(0.5, 6);
    const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
    await act(async () => { root.render(<StrictMode><PixiReplay replay={replay} playing restartToken={0} /></StrictMode>); await Promise.resolve(); await Promise.resolve(); });
    expect(pixiState.applications).toHaveLength(2); expect(pixiState.applications[0]).toMatchObject({ initialized: true, destroyed: true }); expect(pixiState.applications[1]).toMatchObject({ initialized: true, destroyed: false }); expect(host.querySelector("canvas")).not.toBeNull();
    await act(async () => root.unmount());
  });
  it("submits from the frontend without a seed and mounts the selected replay", async () => {
    const topBattles = Array.from({ length: 5 }, (_, index) => ({ rank: index + 1, hpDifference: index + 1, dramaScore: 100 - index, replay: { ...replay, runId: `00000000-0000-4000-8000-00000000000${index}`, resultHash: `${replay.resultHash}-${index}` } }));
    const fetchMock = vi.fn(async (..._arguments: unknown[]) => ({ ok: true, json: async () => ({ fighterA: "prabowo", fighterB: "luhut", battleCount: 100, workerCount: 4, elapsedMilliseconds: 250, winnerCounts: { prabowo: 55, luhut: 45 }, rejectedForOverlap: 0, topBattles }) }));
    vi.stubGlobal("fetch", fetchMock); const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
    await act(async () => root.render(<App />));
    await act(async () => { host.querySelector("form")?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(String(request?.body)).not.toContain("seed"); expect(host.textContent).toContain("Run 00000000"); expect(host.querySelector("canvas")).not.toBeNull();
    await act(async () => root.unmount()); vi.unstubAllGlobals();
  });
});
