import { randomUUID } from "node:crypto";
import type { AnnotationType, GapItem, KnowledgeFinding, MotionMetrics, ReferenceAnnotation, TrackedEntity, TrackedFrame } from "@republic-rumble/reference-schema";
import { BALANCE } from "@republic-rumble/sim";

const center = (annotation: ReferenceAnnotation) => ({ x: annotation.geometry.center?.x ?? annotation.geometry.x + annotation.geometry.width / 2, y: annotation.geometry.center?.y ?? annotation.geometry.y + annotation.geometry.height / 2 });
export function trackFromAnnotations(annotations: ReferenceAnnotation[], fps: number, durationMs: number): TrackedEntity[] {
  const frameCount = Math.max(1, Math.floor(durationMs / 1000 * fps)); const types: AnnotationType[] = ["fighter-a", "fighter-b"];
  return types.flatMap((type) => {
    const keys = annotations.filter((item) => item.type === type).slice().sort((a, b) => a.frame - b.frame); if (keys.length === 0) return [];
    const first = keys[0]; const last = keys.at(-1); if (!first || !last) return [];
    const frames: TrackedFrame[] = [];
    for (let frame = 0; frame <= frameCount; frame += 1) { let previous = first; let next = last; for (const key of keys) { if (key.frame <= frame) previous = key; if (key.frame >= frame) { next = key; break; } } const span = Math.max(1, next.frame - previous.frame); const t = Math.max(0, Math.min(1, (frame - previous.frame) / span)); const a = center(previous); const b = center(next); frames.push({ frame, timestampMs: frame / fps * 1000, x: previous.geometry.x + (next.geometry.x - previous.geometry.x) * t, y: previous.geometry.y + (next.geometry.y - previous.geometry.y) * t, width: previous.geometry.width + (next.geometry.width - previous.geometry.width) * t, height: previous.geometry.height + (next.geometry.height - previous.geometry.height) * t, centerX: a.x + (b.x - a.x) * t, centerY: a.y + (b.y - a.y) * t, confidence: previous.id === next.id ? 0.7 : 0.9 }); }
    return [{ entityType: type, label: type, frames }];
  });
}
const distance = (a: TrackedFrame, b: TrackedFrame): number => Math.hypot(a.centerX - b.centerX, a.centerY - b.centerY);
export function calculateMotionMetrics(entities: TrackedEntity[]): MotionMetrics {
  const a = entities.find((item) => item.entityType === "fighter-a")?.frames ?? []; const b = entities.find((item) => item.entityType === "fighter-b")?.frames ?? []; const count = Math.min(a.length, b.length); const separations: number[] = []; const speeds: number[] = []; let contactDurationMs = 0; let knockbackDistance = 0; let wallBounceDistance = 0;
  for (let index = 0; index < count; index += 1) {
    const af = a[index]; const bf = b[index]; if (!af || !bf) continue;
    const gap = distance(af, bf); separations.push(gap);
    const previousA = a[index - 1]; const previousB = b[index - 1]; const previousGap = separations[index - 1];
    if (gap <= (af.width + bf.width) / 2 && previousA) contactDurationMs += Math.max(0, af.timestampMs - previousA.timestampMs);
    if (!previousA || !previousB || previousGap === undefined) continue;
    const dt = Math.max(.001, (af.timestampMs - previousA.timestampMs) / 1000); speeds.push(distance(af, previousA) / dt, distance(bf, previousB) / dt);
    if (gap - previousGap > .015) knockbackDistance += gap - previousGap;
    const previousPreviousA = a[index - 2]; const previousPreviousB = b[index - 2];
    for (const [now, before, older] of [[af, previousA, previousPreviousA], [bf, previousB, previousPreviousB]] as const) { const priorCenter = older?.centerX ?? .5; if ((now.centerX < .08 || now.centerX > .92) && Math.sign(now.centerX - before.centerX) !== Math.sign(before.centerX - priorCenter)) wallBounceDistance += distance(now, before); }
  }
  return { units: { distance: "arena-widths", velocity: "arena-widths-per-second", duration: "milliseconds" }, averageFighterSeparation: separations.length ? separations.reduce((x, y) => x + y, 0) / separations.length : 0, minimumFighterSeparation: separations.length ? Math.min(...separations) : 0, maximumFighterSpeed: speeds.length ? Math.max(...speeds) : 0, averageFighterSpeed: speeds.length ? speeds.reduce((x, y) => x + y, 0) / speeds.length : 0, contactDurationMs, knockbackDistance, wallBounceDistance, sampleCount: count };
}

export function findingsFromMetrics(referenceId: string, metrics: MotionMetrics): KnowledgeFinding[] { const now = new Date().toISOString(); return [
  ["contact-duration", metrics.contactDurationMs, "milliseconds", "Durasi kedekatan dua fighter yang terukur dari bounding box.", "contactDamageCooldownSeconds"],
  ["knockback-distance", metrics.knockbackDistance, "arena-widths", "Akumulasi pemisahan setelah kontak sebagai proksi knockback.", "contactSeparationImpulse"],
  ["wall-bounce-distance", metrics.wallBounceDistance, "arena-widths", "Gerak yang terukur saat fighter berada dekat dinding.", "wallBounceRetention"],
  ["average-fighter-separation", metrics.averageFighterSeparation, "arena-widths", "Jarak pusat rata-rata antara fighter.", "minExtraSeparation"],
].map(([category, value, unit, inference, parameterPath]) => ({ id: randomUUID(), referenceId, category: String(category), evidence: `Local tracker, ${metrics.sampleCount} paired frames`, timestampMs: 0, measurement: { value: Number(value), unit: String(unit) }, inference: String(inference), confidence: metrics.sampleCount > 20 ? .78 : .52, parameterPath: String(parameterPath), reviewStatus: "needs-review" as const, createdAt: now })); }

export function buildGapReport(reference: MotionMetrics, simulator?: Partial<MotionMetrics>): GapItem[] {
  const sim = { contactDurationMs: simulator?.contactDurationMs ?? BALANCE.contactDamageCooldownSeconds * 1000, knockbackDistance: simulator?.knockbackDistance ?? BALANCE.contactSeparationImpulse / 10, wallBounceDistance: simulator?.wallBounceDistance ?? BALANCE.wallBounceRetention / 10, averageFighterSeparation: simulator?.averageFighterSeparation ?? BALANCE.minExtraSeparation };
  const rows = [
    ["contact-duration", reference.contactDurationMs, sim.contactDurationMs, "milliseconds", "contactDamageCooldownSeconds", BALANCE.contactDamageCooldownSeconds, Math.max(.05, reference.contactDurationMs / 1000)],
    ["knockback-distance", reference.knockbackDistance, sim.knockbackDistance, "arena-widths", "contactSeparationImpulse", BALANCE.contactSeparationImpulse, Math.max(.1, reference.knockbackDistance * 10)],
    ["wall-bounce-distance", reference.wallBounceDistance, sim.wallBounceDistance, "arena-widths", "wallBounceRetention", BALANCE.wallBounceRetention, Math.min(1.2, Math.max(.1, reference.wallBounceDistance * 10))],
    ["average-fighter-separation", reference.averageFighterSeparation, sim.averageFighterSeparation, "arena-widths", "minExtraSeparation", BALANCE.minExtraSeparation, Math.max(.01, reference.averageFighterSeparation)],
  ] as const;
  return rows.map(([category, referenceValue, simulatorValue, unit, parameterPath, currentValue, suggestedValue]) => { const difference = referenceValue - simulatorValue; const relative = Math.abs(difference) / Math.max(.001, Math.abs(referenceValue)); return { category, priority: relative > .75 ? "critical" : relative > .4 ? "high" : relative > .15 ? "medium" : "low", referenceValue, simulatorValue, difference, unit, evidence: `Measured locally from tracked reference frames; simulator baseline mapped to ${parameterPath}.`, parameterPath, currentValue, suggestedValue, confidence: .68, sideEffects: ["Dapat mengubah tempo battle dan drama ranking; wajib uji determinisme dan terminasi."] }; });
}
