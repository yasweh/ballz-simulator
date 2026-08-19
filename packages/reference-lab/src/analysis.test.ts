import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ReferenceAnnotation } from "@republic-rumble/reference-schema";
import { calculateMotionMetrics, trackFromAnnotations } from "./analysis.js";

function annotation(type: "fighter-a" | "fighter-b", frame: number, x: number): ReferenceAnnotation { return { id: randomUUID(), referenceId: "123e4567-e89b-12d3-a456-426614174000", frame, timestampMs: frame * 100, type, geometry: { x, y: .4, width: .1, height: .1 }, createdAt: new Date().toISOString() }; }

describe("local motion analysis", () => {
  it("interpolates normalized manual keyframes deterministically", () => { const annotations = [annotation("fighter-a", 0, .1), annotation("fighter-a", 10, .3), annotation("fighter-b", 0, .8), annotation("fighter-b", 10, .6)]; const first = trackFromAnnotations(annotations, 10, 1000); const second = trackFromAnnotations(annotations, 10, 1000); expect(first).toEqual(second); expect(first[0]?.frames[5]?.centerX).toBeCloseTo(.25); for (const entity of first) for (const frame of entity.frames) expect([frame.x, frame.y, frame.centerX, frame.centerY].every((value) => value >= 0 && value <= 1)).toBe(true); });
  it("calculates finite separation, velocity and contact metrics", () => { const tracked = trackFromAnnotations([annotation("fighter-a", 0, .2), annotation("fighter-a", 10, .5), annotation("fighter-b", 0, .8), annotation("fighter-b", 10, .51)], 10, 1000); const metrics = calculateMotionMetrics(tracked); expect(metrics.sampleCount).toBe(11); expect(metrics.averageFighterSpeed).toBeGreaterThan(0); expect(metrics.contactDurationMs).toBeGreaterThan(0); expect(Object.values(metrics).filter((value): value is number => typeof value === "number").every(Number.isFinite)).toBe(true); });
});

