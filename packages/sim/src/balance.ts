import { readFileSync } from "node:fs";
import path from "node:path";

export const DEFAULT_BALANCE = Object.freeze({
  arenaHalfWidth: 8,
  arenaHalfHeight: 13,
  wallThickness: 0.5,

  // Fighter locomotion. Fighters are driven by an explicit heading and cruise speed rather than by
  // physics impulses, so motion stays smooth and can never leave the arena.
  /** Extra heading change allowed per second on top of a fighter's own turnRate, while far from the opponent. */
  steeringTurnBonus: 1.1,
  /** Half-width of the dead-band around preferredRange where a fighter stops closing or backing off. */
  rangeToleranceUnits: 0.55,
  /** How strongly a fighter circles its opponent rather than walking straight at it. */
  orbitWeight: 0.95,
  /** Seeded range for how long a fighter keeps circling the same way before flipping. */
  minimumOrbitHoldTicks: 90,
  maximumOrbitHoldTicks: 220,
  /** Steering starts bending away from a wall this many world units out. */
  wallAvoidMarginUnits: 2.1,
  wallAvoidWeight: 1.7,
  /** Fraction of cruise speed retained while a fighter is telegraphing an attack. */
  windupSpeedFactor: 0.42,
  /** Fraction of cruise speed retained during the recovery frames right after a hit is taken. */
  hurtSpeedFactor: 0.55,
  /** Time constant of the exponential decay applied to knockback velocity, in seconds. */
  knockbackDecaySeconds: 0.4,
  maxKnockbackSpeed: 9.5,
  maxFighterSpeed: 13,
  /** Speed kept after a wall reflection, as a fraction. Below 1 so ricochets settle instead of pinballing. */
  wallBounceRetention: 0.92,

  // Fighter versus fighter contact.
  minExtraSeparation: 0.12,
  contactDamageCooldownSeconds: 0.7,
  contactDamageMinimumSpeed: 3.2,
  contactDamagePerSpeed: 2.6,
  contactDamageMaximum: 22,
  contactSeparationImpulse: 2.4,

  // Attack scheduling.
  /** Both fighters would otherwise fire in lock-step forever; a seeded jitter keeps volleys readable. */
  attackJitterSeconds: 0.22,
  firstAttackDelaySeconds: 1.1,

  // Projectiles.
  projectileRestitution: 0.96,
  projectileLinearDamping: 0.02,

  snapshotIntervalTicks: 4,
  defaultMaxDurationSeconds: 45,
});

export type BalanceConfiguration = { -readonly [Key in keyof typeof DEFAULT_BALANCE]: number };

function loadOverrides(): Partial<BalanceConfiguration> {
  try {
    const parsed = JSON.parse(readFileSync(path.join(process.cwd(), "config", "balance-overrides.json"), "utf8")) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(parsed).filter(([key, value]) => key in DEFAULT_BALANCE && typeof value === "number" && Number.isFinite(value))) as Partial<BalanceConfiguration>;
  } catch {
    return {};
  }
}

export const BALANCE: BalanceConfiguration = { ...DEFAULT_BALANCE, ...loadOverrides() };

export function reloadBalanceConfiguration(): BalanceConfiguration {
  Object.assign(BALANCE, DEFAULT_BALANCE, loadOverrides());
  return BALANCE;
}
