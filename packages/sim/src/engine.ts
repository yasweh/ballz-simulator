import { randomUUID } from "node:crypto";
import RAPIER from "@dimforge/rapier2d-compat";
import { getFighter, type AttackDefinition, type FighterDefinition } from "@republic-rumble/content";

import { BALANCE } from "./balance.js";
import { createSimulationContext, type SimulationContext } from "./context.js";
import { deterministicHash } from "./hash.js";
import {
  ENGINE_VERSION,
  type BattleEvent,
  type BattleMetrics,
  type BattleOptions,
  type BattleReplay,
  type BattleSnapshot,
  type FighterActionState,
  type FighterSnapshot,
  type ProjectileBehavior,
  type ProjectileSnapshot,
  type SoundParameters,
  type VectorSnapshot,
  type VisualParameters,
} from "./types.js";

let rapierInitialization: Promise<unknown> | undefined;
function initializeRapier(): Promise<unknown> { return (rapierInitialization ??= RAPIER.init()); }

type EventQueue = InstanceType<typeof RAPIER.EventQueue>;
type RigidBody = InstanceType<typeof RAPIER.RigidBody>;
type World = InstanceType<typeof RAPIER.World>;

/**
 * Fighters are deliberately *not* Rapier bodies. Their motion is a heading plus a cruise speed that
 * the engine integrates itself, so containment is a hard clamp rather than a collision response.
 * That is what makes leaving the arena impossible instead of merely unlikely.
 */
interface FighterRuntime {
  definition: FighterDefinition;
  attack: AttackDefinition;
  hp: number;
  maxHp: number;
  position: VectorSnapshot;
  /** Self-propulsion heading in radians. */
  heading: number;
  /** Current self-propulsion speed in world units per second, eased towards the cruise target. */
  speed: number;
  /** Decaying external velocity from knockback and collisions. */
  knock: VectorSnapshot;
  orbitDirection: -1 | 1;
  orbitFlipTick: number;
  actionState: FighterActionState;
  actionStateUntilTick: number;
  phase: "ready" | "windup" | "firing";
  nextAttackTick: number;
  windupEndTick: number;
  pendingSpawns: PendingSpawn[];
  chargeUntilTick: number;
  chargeHeading: number;
  chargeHitLanded: boolean;
  contactCooldown: number;
  wallBounceEventTick: number;
  damageDealt: number;
  defeatedAtTick?: number;
}

interface PendingSpawn {
  tick: number;
  index: number;
  count: number;
  kind: "projectile" | "shockwave" | "charge";
  /** Absolute launch angle, or undefined when the spawn re-aims at fire time (streams). */
  angle?: number;
  /** Launch speed multiplier, used to spread dropped mines into a line. */
  speedScale?: number;
}

interface ProjectileRuntime {
  id: number;
  ownerId: string;
  attack: AttackDefinition;
  behavior: ProjectileBehavior;
  body: RigidBody;
  colliderHandle: number;
  speed: number;
  radius: number;
  spawnTick: number;
  expiresAtTick: number;
  bouncesRemaining: number;
  hitCap: number;
  hitCounts: Map<string, number>;
  armed: boolean;
  armAtTick: number;
  returning: boolean;
  orbitAngle: number;
  visual: VisualParameters;
}

interface Runtime {
  world: World;
  eventQueue: EventQueue;
  context: SimulationContext;
  fighters: [FighterRuntime, FighterRuntime];
  projectiles: Map<number, ProjectileRuntime>;
  wallColliders: Set<number>;
  events: BattleEvent[];
  snapshots: BattleSnapshot[];
  nextEntityId: number;
  metrics: BattleMetrics;
  maxDurationSeconds: number;
  separationSamples: number;
  separationTotal: number;
  currentOverlapSeconds: number;
  idleTicks: number;
  lastLead: string | undefined;
  visualEvents: Array<{ tick: number; parameters: VisualParameters }>;
  soundEvents: Array<{ tick: number; parameters: SoundParameters }>;
}

const PROJECTILE_GROUPS = 0x0002_0004;
const WALL_GROUPS = 0x0004_0002;
const TWO_PI = Math.PI * 2;

const toWorld = (pixels: number): number => pixels / 100;
const eventTime = (context: SimulationContext): number => Number((context.tick * context.fixedDeltaSeconds).toFixed(6));
const vector = (x: number, y: number): VectorSnapshot => ({ x: Number(x.toFixed(6)), y: Number(y.toFixed(6)) });
const magnitude = (x: number, y: number): number => Math.hypot(x, y);
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
function normalized(x: number, y: number): VectorSnapshot { const m = magnitude(x, y); return m > 0.000001 ? { x: x / m, y: y / m } : { x: 1, y: 0 }; }
const ticksFor = (runtime: Runtime, value: number): number => Math.max(1, Math.ceil(value / runtime.context.fixedDeltaSeconds));

/** Shortest signed angular difference from `from` to `to`, always within (-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  let delta = (to - from) % TWO_PI;
  if (delta > Math.PI) delta -= TWO_PI;
  if (delta <= -Math.PI) delta += TWO_PI;
  return delta;
}

/** Rotate `from` towards `to` by at most `maxStep` radians. This is what makes turns read as smooth. */
export function rotateToward(from: number, to: number, maxStep: number): number {
  return from + clamp(angleDelta(from, to), -maxStep, maxStep);
}

/**
 * Desired heading for a fighter: hold `preferredRange` from the opponent, circle it, and bend away
 * from walls before touching them. The result is a unit vector, never a raw "walk at the enemy".
 */
export function computeSteeringDirection(
  position: VectorSnapshot,
  target: VectorSnapshot,
  preferredRange: number,
  orbitDirection: -1 | 1,
  halfWidth = BALANCE.arenaHalfWidth,
  halfHeight = BALANCE.arenaHalfHeight,
): VectorSnapshot {
  const dx = target.x - position.x;
  const dy = target.y - position.y;
  const toward = normalized(dx, dy);
  const error = magnitude(dx, dy) - preferredRange;
  const radial = Math.abs(error) <= BALANCE.rangeToleranceUnits ? 0 : clamp(error / 2.2, -1, 1);
  const tangent = { x: -toward.y * orbitDirection, y: toward.x * orbitDirection };

  const margin = BALANCE.wallAvoidMarginUnits;
  const avoidX = position.x > halfWidth - margin ? -(position.x - (halfWidth - margin)) / margin
    : position.x < -halfWidth + margin ? (-halfWidth + margin - position.x) / margin : 0;
  const avoidY = position.y > halfHeight - margin ? -(position.y - (halfHeight - margin)) / margin
    : position.y < -halfHeight + margin ? (-halfHeight + margin - position.y) / margin : 0;

  return normalized(
    toward.x * radial + tangent.x * BALANCE.orbitWeight + avoidX * BALANCE.wallAvoidWeight,
    toward.y * radial + tangent.y * BALANCE.orbitWeight + avoidY * BALANCE.wallAvoidWeight,
  );
}

/** Damage from a body-to-body collision, given the closing speed and the pair's shared cooldown. */
export function contactImpactDamage(closingSpeed: number, cooldownSeconds: number): number {
  if (cooldownSeconds > 0 || closingSpeed < BALANCE.contactDamageMinimumSpeed) return 0;
  return Math.min(BALANCE.contactDamageMaximum, (closingSpeed - BALANCE.contactDamageMinimumSpeed) * BALANCE.contactDamagePerSpeed);
}

function sound(runtime: Runtime, familyId: string, gain = 0.82, signatureId?: string): SoundParameters {
  const value = { familyId, variation: runtime.context.rng.integer(0, 1), gain, ...(signatureId === undefined ? {} : { signatureId }) };
  runtime.soundEvents.push({ tick: runtime.context.tick, parameters: value });
  return value;
}

function visual(runtime: Runtime, attack: AttackDefinition, rotation = 0, scale = 1): VisualParameters {
  const value = { ...attack.visual, rotation: Number(rotation.toFixed(5)), scale, variant: runtime.context.rng.integer(0, 3) };
  runtime.visualEvents.push({ tick: runtime.context.tick, parameters: value });
  return value;
}

function createWalls(world: World): Set<number> {
  const b = BALANCE;
  const descriptors = [
    RAPIER.ColliderDesc.cuboid(b.arenaHalfWidth + b.wallThickness, b.wallThickness).setTranslation(0, -b.arenaHalfHeight - b.wallThickness),
    RAPIER.ColliderDesc.cuboid(b.arenaHalfWidth + b.wallThickness, b.wallThickness).setTranslation(0, b.arenaHalfHeight + b.wallThickness),
    RAPIER.ColliderDesc.cuboid(b.wallThickness, b.arenaHalfHeight + b.wallThickness).setTranslation(-b.arenaHalfWidth - b.wallThickness, 0),
    RAPIER.ColliderDesc.cuboid(b.wallThickness, b.arenaHalfHeight + b.wallThickness).setTranslation(b.arenaHalfWidth + b.wallThickness, 0),
  ];
  return new Set(descriptors.map((descriptor) => world.createCollider(
    descriptor.setRestitution(1).setFriction(0).setCollisionGroups(WALL_GROUPS).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
  ).handle));
}

function createFighter(definition: FighterDefinition, position: VectorSnapshot, heading: number, orbitDirection: -1 | 1): FighterRuntime {
  return {
    definition, attack: definition.attack,
    hp: definition.stats.maxHp, maxHp: definition.stats.maxHp,
    position: { ...position }, heading, speed: 0, knock: { x: 0, y: 0 },
    orbitDirection, orbitFlipTick: 0,
    actionState: "moving", actionStateUntilTick: 0,
    phase: "ready", nextAttackTick: 0, windupEndTick: Number.POSITIVE_INFINITY,
    pendingSpawns: [], chargeUntilTick: -1, chargeHeading: heading, chargeHitLanded: false,
    contactCooldown: 0, wallBounceEventTick: -999, damageDealt: 0,
  };
}

const opponentOf = (runtime: Runtime, fighter: FighterRuntime): FighterRuntime => (runtime.fighters[0] === fighter ? runtime.fighters[1] : runtime.fighters[0]);
const findFighter = (runtime: Runtime, id: string): FighterRuntime | undefined => runtime.fighters.find((fighter) => fighter.definition.id === id);
const isCharging = (runtime: Runtime, fighter: FighterRuntime): boolean => runtime.context.tick <= fighter.chargeUntilTick;

function setActionState(runtime: Runtime, fighter: FighterRuntime, state: FighterActionState, durationSeconds: number): void {
  fighter.actionState = state;
  fighter.actionStateUntilTick = runtime.context.tick + ticksFor(runtime, durationSeconds);
}

function currentActionState(runtime: Runtime, fighter: FighterRuntime): FighterActionState {
  if (runtime.context.tick < fighter.actionStateUntilTick) return fighter.actionState;
  return fighter.speed + magnitude(fighter.knock.x, fighter.knock.y) > 0.35 ? "moving" : "idle";
}

function addKnock(fighter: FighterRuntime, direction: VectorSnapshot, magnitudeUnits: number): void {
  const next = { x: fighter.knock.x + direction.x * magnitudeUnits, y: fighter.knock.y + direction.y * magnitudeUnits };
  const length = magnitude(next.x, next.y);
  const scale = length > BALANCE.maxKnockbackSpeed ? BALANCE.maxKnockbackSpeed / length : 1;
  fighter.knock = { x: next.x * scale, y: next.y * scale };
}

function applyDamage(
  runtime: Runtime,
  source: FighterRuntime,
  target: FighterRuntime,
  amount: number,
  cause: "projectile" | "shockwave" | "charge" | "collision",
  knockback: number,
  direction: VectorSnapshot,
  family: string,
): void {
  if (target.hp <= 0 || amount <= 0) return;
  const dealt = Math.min(target.hp, amount);
  target.hp = Math.max(0, target.hp - dealt);
  source.damageDealt += dealt;
  runtime.metrics.totalDamage += dealt;
  if (cause === "projectile") runtime.metrics.projectileHits += 1;
  else if (cause === "shockwave") runtime.metrics.shockwaveHits += 1;
  else if (cause === "charge") runtime.metrics.chargeHits += 1;

  const heavy = amount >= 55 || cause === "charge";
  setActionState(runtime, target, "hurt", heavy ? 0.3 : 0.18);
  if (knockback > 0) addKnock(target, direction, toWorld(knockback));

  runtime.events.push({
    type: "damage", tick: runtime.context.tick, time: eventTime(runtime.context),
    sourceId: source.definition.id, targetId: target.definition.id,
    amount: Number(dealt.toFixed(4)), remainingHp: Number(target.hp.toFixed(4)),
    cause, heavy, position: vector(target.position.x, target.position.y),
    sound: sound(runtime, family, heavy ? 0.94 : 0.74),
  });

  if (target.hp === 0 && target.defeatedAtTick === undefined) {
    target.defeatedAtTick = runtime.context.tick;
    runtime.events.push({ type: "fighter_defeated", tick: runtime.context.tick, time: eventTime(runtime.context), fighterId: target.definition.id });
  }
}

// ---------------------------------------------------------------------------------------------
// Attack scheduling: wind-up, release, then a shape-specific spawn list
// ---------------------------------------------------------------------------------------------

function scheduleFirstAttack(runtime: Runtime, fighter: FighterRuntime): void {
  fighter.nextAttackTick = ticksFor(runtime, BALANCE.firstAttackDelaySeconds + runtime.context.rng.range(0, BALANCE.attackJitterSeconds * 3));
}

function startWindup(runtime: Runtime, fighter: FighterRuntime, target: FighterRuntime): void {
  const attack = fighter.attack;
  const aim = normalized(target.position.x - fighter.position.x, target.position.y - fighter.position.y);
  fighter.phase = "windup";
  fighter.windupEndTick = runtime.context.tick + ticksFor(runtime, Math.max(attack.windupSeconds, runtime.context.fixedDeltaSeconds));
  setActionState(runtime, fighter, "windup", attack.windupSeconds);
  runtime.events.push({
    type: "attack_windup", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterId: fighter.definition.id, attackId: attack.id, shape: attack.shape,
    durationSeconds: attack.windupSeconds, position: vector(fighter.position.x, fighter.position.y), aim,
    visual: visual(runtime, attack, Math.atan2(aim.y, aim.x)),
    sound: sound(runtime, "attack-windup", 0.5),
  });
}

function buildSpawns(runtime: Runtime, fighter: FighterRuntime, baseAngle: number): PendingSpawn[] {
  const attack = fighter.attack;
  const tick = runtime.context.tick;
  const burst = ticksFor(runtime, attack.burstIntervalSeconds ?? 0.12);
  const count = attack.count;
  const spawns: PendingSpawn[] = [];

  if (attack.shape === "shockwave") {
    for (let index = 0; index < count; index += 1) spawns.push({ tick: tick + burst * index, index, count, kind: "shockwave" });
    return spawns;
  }
  if (attack.shape === "charge") return [{ tick, index: 0, count: 1, kind: "charge", angle: baseAngle }];
  if (attack.shape === "spread") {
    const spread = attack.spreadRadians ?? 0;
    for (let index = 0; index < count; index += 1) {
      const fraction = count === 1 ? 0 : index / (count - 1) - 0.5;
      spawns.push({ tick, index, count, kind: "projectile", angle: baseAngle + fraction * spread });
    }
    return spawns;
  }
  if (attack.shape === "ring" || attack.shape === "orbit") {
    for (let index = 0; index < count; index += 1) spawns.push({ tick, index, count, kind: "projectile", angle: baseAngle + (index * TWO_PI) / count });
    return spawns;
  }
  if (attack.shape === "stream") {
    // Streams re-aim on every shot, which is what lets a conveyor track a moving target.
    for (let index = 0; index < count; index += 1) spawns.push({ tick: tick + burst * index, index, count, kind: "projectile" });
    return spawns;
  }
  if (attack.shape === "mine-line") {
    // Rising launch speeds turn one burst into an evenly spaced line of drops.
    for (let index = 0; index < count; index += 1) spawns.push({ tick: tick + burst * index, index, count, kind: "projectile", angle: baseAngle, speedScale: 0.4 + index * 0.19 });
    return spawns;
  }
  return [{ tick, index: 0, count: 1, kind: "projectile", angle: baseAngle }];
}

function releaseAttack(runtime: Runtime, fighter: FighterRuntime, target: FighterRuntime): void {
  const attack = fighter.attack;
  const aim = normalized(target.position.x - fighter.position.x, target.position.y - fighter.position.y);
  const baseAngle = Math.atan2(aim.y, aim.x);
  fighter.phase = "firing";
  fighter.windupEndTick = Number.POSITIVE_INFINITY;
  fighter.pendingSpawns = buildSpawns(runtime, fighter, baseAngle);
  setActionState(runtime, fighter, "attacking", Math.max(0.26, attack.windupSeconds * 0.6));
  runtime.metrics.attacksLaunched += 1;
  runtime.events.push({
    type: "attack_released", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterId: fighter.definition.id, attackId: attack.id, shape: attack.shape,
    position: vector(fighter.position.x, fighter.position.y), aim,
    visual: visual(runtime, attack, baseAngle),
    sound: sound(runtime, attack.visual.soundFamilyId, 0.88, attack.visual.signatureSoundId),
  });
  const jitter = runtime.context.rng.range(-BALANCE.attackJitterSeconds, BALANCE.attackJitterSeconds);
  fighter.nextAttackTick = runtime.context.tick + ticksFor(runtime, Math.max(0.4, attack.intervalSeconds + jitter));
}

function spawnProjectile(runtime: Runtime, fighter: FighterRuntime, target: FighterRuntime, spawn: PendingSpawn): void {
  const attack = fighter.attack;
  const angle = spawn.angle ?? Math.atan2(target.position.y - fighter.position.y, target.position.x - fighter.position.x);
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  const radius = toWorld(attack.radius);
  const speed = toWorld(attack.speed ?? 600) * (spawn.speedScale ?? 1);
  const offset = toWorld(fighter.definition.stats.radius) + radius + 0.06;
  const orbitRadius = toWorld(attack.orbitRadius ?? 150);
  const isOrbit = attack.behavior === "orbit";

  const start = isOrbit
    ? { x: fighter.position.x + Math.cos(angle) * orbitRadius, y: fighter.position.y + Math.sin(angle) * orbitRadius }
    : {
        x: clamp(fighter.position.x + direction.x * offset, -BALANCE.arenaHalfWidth + radius, BALANCE.arenaHalfWidth - radius),
        y: clamp(fighter.position.y + direction.y * offset, -BALANCE.arenaHalfHeight + radius, BALANCE.arenaHalfHeight - radius),
      };

  const body = runtime.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y)
      .setLinvel(direction.x * speed, direction.y * speed)
      .setLinearDamping(attack.behavior === "mine" ? 2.6 : BALANCE.projectileLinearDamping)
      .setCcdEnabled(true)
      .setGravityScale(0),
  );
  const collider = runtime.world.createCollider(
    RAPIER.ColliderDesc.ball(radius).setDensity(0.14).setRestitution(BALANCE.projectileRestitution)
      .setFriction(0).setCollisionGroups(PROJECTILE_GROUPS).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
    body,
  );

  const projectileVisual = visual(runtime, attack, angle);
  const id = runtime.nextEntityId++;
  runtime.projectiles.set(collider.handle, {
    id, ownerId: fighter.definition.id, attack, behavior: attack.behavior, body, colliderHandle: collider.handle,
    speed, radius, spawnTick: runtime.context.tick,
    expiresAtTick: runtime.context.tick + ticksFor(runtime, attack.lifetimeSeconds),
    bouncesRemaining: attack.bounces, hitCap: attack.perTargetHitCap, hitCounts: new Map(),
    armed: attack.behavior !== "mine", armAtTick: runtime.context.tick + ticksFor(runtime, attack.armDelaySeconds ?? 0.3),
    returning: false, orbitAngle: angle, visual: projectileVisual,
  });
  if (spawn.index > 0) sound(runtime, attack.visual.soundFamilyId, 0.42);
  runtime.events.push({
    type: "projectile_launched", tick: runtime.context.tick, time: eventTime(runtime.context),
    projectileId: id, ownerId: fighter.definition.id, attackId: attack.id,
    burstIndex: spawn.index, burstCount: spawn.count,
    position: vector(start.x, start.y), visual: projectileVisual,
  });
}

function emitShockwave(runtime: Runtime, fighter: FighterRuntime, target: FighterRuntime, spawn: PendingSpawn): void {
  const attack = fighter.attack;
  const radius = toWorld(attack.blastRadius ?? 300);
  runtime.events.push({
    type: "shockwave", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterId: fighter.definition.id, attackId: attack.id,
    position: vector(fighter.position.x, fighter.position.y), radius,
    pulseIndex: spawn.index, durationSeconds: attack.lifetimeSeconds,
    visual: visual(runtime, attack, 0, radius),
    sound: sound(runtime, attack.visual.soundFamilyId, 0.9, spawn.index === 0 ? attack.visual.signatureSoundId : undefined),
  });
  const dx = target.position.x - fighter.position.x;
  const dy = target.position.y - fighter.position.y;
  const distance = magnitude(dx, dy);
  if (distance > radius + toWorld(target.definition.stats.radius)) return;
  // Falls off towards the rim, so catching the edge of a pulse is survivable.
  const falloff = 0.55 + 0.45 * (1 - clamp(distance / Math.max(0.001, radius), 0, 1));
  applyDamage(runtime, fighter, target, attack.damage * falloff, "shockwave", attack.knockback, normalized(dx, dy), attack.visual.soundFamilyId);
}

function beginCharge(runtime: Runtime, fighter: FighterRuntime, spawn: PendingSpawn): void {
  const attack = fighter.attack;
  const angle = spawn.angle ?? fighter.heading;
  fighter.chargeHeading = angle;
  fighter.chargeHitLanded = false;
  fighter.chargeUntilTick = runtime.context.tick + ticksFor(runtime, attack.chargeSeconds ?? 0.5);
  runtime.events.push({
    type: "charge", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterId: fighter.definition.id, attackId: attack.id,
    from: vector(fighter.position.x, fighter.position.y), aim: vector(Math.cos(angle), Math.sin(angle)),
    durationSeconds: attack.chargeSeconds ?? 0.5,
    visual: visual(runtime, attack, angle),
    sound: sound(runtime, attack.visual.soundFamilyId, 0.92, attack.visual.signatureSoundId),
  });
}

function updateAttack(runtime: Runtime, fighter: FighterRuntime): void {
  if (fighter.hp <= 0) return;
  const target = opponentOf(runtime, fighter);

  const due = fighter.pendingSpawns.filter((spawn) => spawn.tick <= runtime.context.tick);
  if (due.length > 0) {
    fighter.pendingSpawns = fighter.pendingSpawns.filter((spawn) => spawn.tick > runtime.context.tick);
    for (const spawn of due) {
      if (spawn.kind === "shockwave") emitShockwave(runtime, fighter, target, spawn);
      else if (spawn.kind === "charge") beginCharge(runtime, fighter, spawn);
      else spawnProjectile(runtime, fighter, target, spawn);
    }
  }
  if (fighter.phase === "firing" && fighter.pendingSpawns.length === 0) fighter.phase = "ready";
  if (target.hp <= 0) return;

  if (fighter.phase === "windup" && runtime.context.tick >= fighter.windupEndTick) releaseAttack(runtime, fighter, target);
  else if (fighter.phase === "ready" && runtime.context.tick >= fighter.nextAttackTick) startWindup(runtime, fighter, target);
}

// ---------------------------------------------------------------------------------------------
// Movement, containment, separation
// ---------------------------------------------------------------------------------------------

function updateMovement(runtime: Runtime, fighter: FighterRuntime): void {
  const dt = runtime.context.fixedDeltaSeconds;
  const decay = Math.exp(-dt / BALANCE.knockbackDecaySeconds);
  fighter.knock = { x: fighter.knock.x * decay, y: fighter.knock.y * decay };

  if (fighter.hp <= 0) {
    fighter.speed *= 0.9;
  } else if (isCharging(runtime, fighter)) {
    fighter.heading = fighter.chargeHeading;
    fighter.speed = toWorld(fighter.attack.chargeSpeed ?? 1000);
  } else {
    if (runtime.context.tick >= fighter.orbitFlipTick) {
      fighter.orbitDirection = runtime.context.rng.boolean() ? 1 : -1;
      fighter.orbitFlipTick = runtime.context.tick + runtime.context.rng.integer(BALANCE.minimumOrbitHoldTicks, BALANCE.maximumOrbitHoldTicks);
    }
    const target = opponentOf(runtime, fighter);
    const desired = computeSteeringDirection(fighter.position, target.position, toWorld(fighter.definition.preferredRange), fighter.orbitDirection);
    const maxTurn = (fighter.definition.stats.turnRate + BALANCE.steeringTurnBonus) * dt;
    fighter.heading = rotateToward(fighter.heading, Math.atan2(desired.y, desired.x), maxTurn);

    const state = currentActionState(runtime, fighter);
    const factor = state === "windup" ? BALANCE.windupSpeedFactor : state === "hurt" ? BALANCE.hurtSpeedFactor : 1;
    const cruise = toWorld(fighter.definition.stats.moveSpeed) * factor;
    fighter.speed += (cruise - fighter.speed) * Math.min(1, dt * 7);
  }

  const vx = Math.cos(fighter.heading) * fighter.speed + fighter.knock.x;
  const vy = Math.sin(fighter.heading) * fighter.speed + fighter.knock.y;
  const length = magnitude(vx, vy);
  const scale = length > BALANCE.maxFighterSpeed ? BALANCE.maxFighterSpeed / length : 1;
  fighter.position = { x: fighter.position.x + vx * scale * dt, y: fighter.position.y + vy * scale * dt };
}

/**
 * Hard containment. Positions are clamped to the arena every tick and the heading is mirrored on the
 * wall normal, so a fighter cannot end a tick outside the box no matter how hard it was hit.
 */
function containFighter(runtime: Runtime, fighter: FighterRuntime): void {
  const radius = toWorld(fighter.definition.stats.radius);
  const limitX = BALANCE.arenaHalfWidth - radius;
  const limitY = BALANCE.arenaHalfHeight - radius;
  let normalX = 0;
  let normalY = 0;

  if (fighter.position.x > limitX) { fighter.position.x = limitX; normalX = -1; }
  else if (fighter.position.x < -limitX) { fighter.position.x = -limitX; normalX = 1; }
  if (fighter.position.y > limitY) { fighter.position.y = limitY; normalY = -1; }
  else if (fighter.position.y < -limitY) { fighter.position.y = -limitY; normalY = 1; }
  if (normalX === 0 && normalY === 0) return;

  const normal = normalized(normalX, normalY);
  const heading = { x: Math.cos(fighter.heading), y: Math.sin(fighter.heading) };
  const headingDot = heading.x * normal.x + heading.y * normal.y;
  if (headingDot < 0) {
    fighter.heading = Math.atan2(heading.y - 2 * headingDot * normal.y, heading.x - 2 * headingDot * normal.x);
  }
  const knockDot = fighter.knock.x * normal.x + fighter.knock.y * normal.y;
  if (knockDot < 0) {
    fighter.knock = {
      x: (fighter.knock.x - 2 * knockDot * normal.x) * BALANCE.wallBounceRetention,
      y: (fighter.knock.y - 2 * knockDot * normal.y) * BALANCE.wallBounceRetention,
    };
  }
  fighter.speed *= BALANCE.wallBounceRetention;
  // A charge that reaches a wall is over; otherwise it would grind along the edge.
  if (isCharging(runtime, fighter)) fighter.chargeUntilTick = runtime.context.tick;

  if (runtime.context.tick - fighter.wallBounceEventTick < 8) return;
  fighter.wallBounceEventTick = runtime.context.tick;
  runtime.metrics.wallBounces += 1;
  const speed = fighter.speed + magnitude(fighter.knock.x, fighter.knock.y);
  runtime.events.push({
    type: "wall_bounce", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterId: fighter.definition.id, speed: Number(speed.toFixed(4)), normal,
    position: vector(fighter.position.x, fighter.position.y),
    sound: sound(runtime, "wall-bounce", clamp(0.3 + speed * 0.07, 0.3, 0.85)),
  });
}

function enforceSeparation(runtime: Runtime): void {
  const [a, b] = runtime.fighters;
  const dx = b.position.x - a.position.x;
  const dy = b.position.y - a.position.y;
  const distance = magnitude(dx, dy);
  runtime.separationTotal += distance;
  runtime.separationSamples += 1;

  const minimum = toWorld(a.definition.stats.radius + b.definition.stats.radius) + BALANCE.minExtraSeparation;
  if (distance >= minimum) { runtime.currentOverlapSeconds = 0; return; }

  const direction = normalized(dx, dy);
  const penetration = minimum - distance;
  a.position = { x: a.position.x - direction.x * penetration * 0.5, y: a.position.y - direction.y * penetration * 0.5 };
  b.position = { x: b.position.x + direction.x * penetration * 0.5, y: b.position.y + direction.y * penetration * 0.5 };
  addKnock(a, { x: -direction.x, y: -direction.y }, BALANCE.contactSeparationImpulse);
  addKnock(b, direction, BALANCE.contactSeparationImpulse);
  a.heading = Math.atan2(-direction.y, -direction.x);
  b.heading = Math.atan2(direction.y, direction.x);

  runtime.currentOverlapSeconds += runtime.context.fixedDeltaSeconds;
  runtime.metrics.longestContinuousOverlapSeconds = Math.max(runtime.metrics.longestContinuousOverlapSeconds, runtime.currentOverlapSeconds);
  runtime.metrics.fighterCollisions += 1;

  const closing = Math.abs(a.speed - b.speed) + magnitude(a.knock.x - b.knock.x, a.knock.y - b.knock.y);
  runtime.events.push({
    type: "fighter_collision", tick: runtime.context.tick, time: eventTime(runtime.context),
    fighterA: a.definition.id, fighterB: b.definition.id, speed: Number(closing.toFixed(4)),
    position: vector((a.position.x + b.position.x) / 2, (a.position.y + b.position.y) / 2),
    sound: sound(runtime, "fighter-collision", 0.6),
  });

  const damage = contactImpactDamage(closing, Math.max(a.contactCooldown, b.contactCooldown));
  if (damage <= 0) return;
  applyDamage(runtime, a, b, damage, "collision", 140, direction, "light-impact");
  applyDamage(runtime, b, a, damage, "collision", 140, { x: -direction.x, y: -direction.y }, "light-impact");
  a.contactCooldown = BALANCE.contactDamageCooldownSeconds;
  b.contactCooldown = BALANCE.contactDamageCooldownSeconds;
}

function resolveChargeContact(runtime: Runtime, fighter: FighterRuntime): void {
  if (!isCharging(runtime, fighter) || fighter.chargeHitLanded) return;
  const target = opponentOf(runtime, fighter);
  if (target.hp <= 0) return;
  const dx = target.position.x - fighter.position.x;
  const dy = target.position.y - fighter.position.y;
  if (magnitude(dx, dy) > toWorld((fighter.attack.blastRadius ?? 180) + target.definition.stats.radius)) return;
  fighter.chargeHitLanded = true;
  fighter.chargeUntilTick = runtime.context.tick;
  applyDamage(runtime, fighter, target, fighter.attack.damage, "charge", fighter.attack.knockback, normalized(dx, dy), fighter.attack.visual.soundFamilyId);
}

// ---------------------------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------------------------

function removeProjectile(runtime: Runtime, projectile: ProjectileRuntime, expired: boolean): void {
  if (!runtime.projectiles.has(projectile.colliderHandle)) return;
  runtime.projectiles.delete(projectile.colliderHandle);
  if (expired) {
    const p = projectile.body.translation();
    runtime.events.push({ type: "projectile_expired", tick: runtime.context.tick, time: eventTime(runtime.context), projectileId: projectile.id, attackId: projectile.attack.id, position: vector(p.x, p.y) });
  }
  runtime.world.removeRigidBody(projectile.body);
}

function steerProjectile(runtime: Runtime, projectile: ProjectileRuntime, toward: VectorSnapshot, turnRate: number): void {
  const p = projectile.body.translation();
  const v = projectile.body.linvel();
  const current = magnitude(v.x, v.y) > 0.001 ? Math.atan2(v.y, v.x) : 0;
  const next = rotateToward(current, Math.atan2(toward.y - p.y, toward.x - p.x), turnRate * runtime.context.fixedDeltaSeconds);
  projectile.body.setLinvel({ x: Math.cos(next) * projectile.speed, y: Math.sin(next) * projectile.speed }, true);
}

function updateProjectiles(runtime: Runtime): void {
  const dt = runtime.context.fixedDeltaSeconds;
  const expired: ProjectileRuntime[] = [];

  for (const projectile of runtime.projectiles.values()) {
    const owner = findFighter(runtime, projectile.ownerId);
    const age = (runtime.context.tick - projectile.spawnTick) * dt;

    if (projectile.behavior === "mine") {
      if (!projectile.armed && runtime.context.tick >= projectile.armAtTick) {
        projectile.armed = true;
        sound(runtime, "mine-arm", 0.4);
      }
      if (projectile.armed) projectile.body.setLinvel({ x: 0, y: 0 }, true);
    } else if (projectile.behavior === "orbit") {
      if (owner === undefined || owner.hp <= 0) { expired.push(projectile); continue; }
      projectile.orbitAngle += (projectile.attack.orbitAngularSpeed ?? 3) * dt;
      const orbitRadius = toWorld(projectile.attack.orbitRadius ?? 150);
      const x = owner.position.x + Math.cos(projectile.orbitAngle) * orbitRadius;
      const y = owner.position.y + Math.sin(projectile.orbitAngle) * orbitRadius;
      const previous = projectile.body.translation();
      projectile.body.setTranslation({ x, y }, true);
      projectile.body.setLinvel({ x: (x - previous.x) / dt, y: (y - previous.y) / dt }, true);
    } else if (projectile.behavior === "homing") {
      const target = owner === undefined ? undefined : opponentOf(runtime, owner);
      if (target !== undefined && target.hp > 0) steerProjectile(runtime, projectile, target.position, projectile.attack.homingTurnRate ?? 2);
    } else if (projectile.behavior === "boomerang") {
      if (!projectile.returning && age >= (projectile.attack.returnAfterSeconds ?? 0.7)) {
        projectile.returning = true;
        projectile.hitCounts.clear();
        sound(runtime, "boomerang-return", 0.42);
      }
      if (projectile.returning && owner !== undefined) {
        steerProjectile(runtime, projectile, owner.position, 6);
        const p = projectile.body.translation();
        if (magnitude(owner.position.x - p.x, owner.position.y - p.y) < toWorld(owner.definition.stats.radius) + projectile.radius) expired.push(projectile);
      }
    }

    if (runtime.context.tick >= projectile.expiresAtTick) expired.push(projectile);
  }
  for (const projectile of expired) removeProjectile(runtime, projectile, true);
}

/**
 * Hit detection is by distance rather than by Rapier contacts. Fighters are not physics bodies, and
 * an explicit check keeps orbiting discs and armed mines exactly as reliable as a fast lance.
 */
function resolveProjectileHits(runtime: Runtime): void {
  const consumed: ProjectileRuntime[] = [];
  for (const projectile of runtime.projectiles.values()) {
    if (!projectile.armed) continue;
    const source = findFighter(runtime, projectile.ownerId);
    if (source === undefined) continue;
    const target = opponentOf(runtime, source);
    if (target.hp <= 0) continue;

    const p = projectile.body.translation();
    if (magnitude(target.position.x - p.x, target.position.y - p.y) > projectile.radius + toWorld(target.definition.stats.radius)) continue;

    const hits = projectile.hitCounts.get(target.definition.id) ?? 0;
    if (hits >= projectile.hitCap) continue;
    projectile.hitCounts.set(target.definition.id, hits + 1);

    const v = projectile.body.linvel();
    const direction = magnitude(v.x, v.y) > 0.001 ? normalized(v.x, v.y) : normalized(target.position.x - p.x, target.position.y - p.y);
    applyDamage(runtime, source, target, projectile.attack.damage, "projectile", projectile.attack.knockback, direction, projectile.attack.visual.soundFamilyId);

    // Orbiting discs stay in play until their own timer runs out; everything else is consumed.
    if (projectile.behavior !== "orbit" && hits + 1 >= projectile.hitCap) consumed.push(projectile);
  }
  for (const projectile of consumed) removeProjectile(runtime, projectile, false);
}

function processProjectileWallEvents(runtime: Runtime): void {
  const removed: ProjectileRuntime[] = [];
  runtime.eventQueue.drainCollisionEvents((first: number, second: number, started: boolean) => {
    if (!started) return;
    const projectile = runtime.projectiles.get(first) ?? runtime.projectiles.get(second);
    if (projectile === undefined) return;
    if (!runtime.wallColliders.has(projectile.colliderHandle === first ? second : first)) return;
    if (projectile.behavior === "mine" || projectile.behavior === "orbit") return;

    const p = projectile.body.translation();
    runtime.metrics.projectileRicochets += 1;
    runtime.events.push({
      type: "projectile_ricochet", tick: runtime.context.tick, time: eventTime(runtime.context),
      projectileId: projectile.id, attackId: projectile.attack.id,
      position: vector(p.x, p.y), sound: sound(runtime, "projectile-wall-ricochet", 0.55),
    });
    projectile.bouncesRemaining -= 1;
    if (projectile.bouncesRemaining < 0) removed.push(projectile);
  });
  for (const projectile of removed) removeProjectile(runtime, projectile, true);
}

// ---------------------------------------------------------------------------------------------
// Bookkeeping
// ---------------------------------------------------------------------------------------------

function toFighterSnapshot(runtime: Runtime, fighter: FighterRuntime): FighterSnapshot {
  const vx = Math.cos(fighter.heading) * fighter.speed + fighter.knock.x;
  const vy = Math.sin(fighter.heading) * fighter.speed + fighter.knock.y;
  const windupRemaining = fighter.phase === "windup" ? Math.max(0, (fighter.windupEndTick - runtime.context.tick) * runtime.context.fixedDeltaSeconds) : 0;
  return {
    id: fighter.definition.id,
    hp: Number(fighter.hp.toFixed(4)), maxHp: fighter.maxHp,
    position: vector(fighter.position.x, fighter.position.y), velocity: vector(vx, vy),
    heading: Number(fighter.heading.toFixed(5)),
    windupRemaining: Number(windupRemaining.toFixed(4)),
    actionState: currentActionState(runtime, fighter),
  };
}

function toProjectileSnapshot(projectile: ProjectileRuntime): ProjectileSnapshot {
  const p = projectile.body.translation();
  const v = projectile.body.linvel();
  return {
    id: projectile.id, ownerId: projectile.ownerId, attackId: projectile.attack.id, behavior: projectile.behavior,
    radius: projectile.radius, position: vector(p.x, p.y), velocity: vector(v.x, v.y),
    rotation: Number(Math.atan2(v.y, v.x).toFixed(5)),
    bouncesRemaining: projectile.bouncesRemaining, armed: projectile.armed, visual: projectile.visual,
  };
}

function recordSnapshot(runtime: Runtime): void {
  runtime.snapshots.push({
    tick: runtime.context.tick, time: eventTime(runtime.context),
    fighters: runtime.fighters.map((fighter) => toFighterSnapshot(runtime, fighter)) as BattleSnapshot["fighters"],
    projectiles: [...runtime.projectiles.values()].sort((a, b) => a.id - b.id).map(toProjectileSnapshot),
    arena: { halfWidth: BALANCE.arenaHalfWidth, halfHeight: BALANCE.arenaHalfHeight },
  });
}

function reduceTimers(runtime: Runtime): void {
  for (const fighter of runtime.fighters) fighter.contactCooldown = Math.max(0, fighter.contactCooldown - runtime.context.fixedDeltaSeconds);
}

function updateMetrics(runtime: Runtime): void {
  const [a, b] = runtime.fighters;
  const lead = a.hp === b.hp ? undefined : a.hp > b.hp ? a.definition.id : b.definition.id;
  if (lead !== undefined && runtime.lastLead !== undefined && lead !== runtime.lastLead) runtime.metrics.leadChanges += 1;
  if (lead !== undefined) runtime.lastLead = lead;
  for (const fighter of runtime.fighters) {
    if (fighter.hp > 0 && fighter.hp / fighter.maxHp <= 0.1 && runtime.context.tick % 60 === 0) runtime.metrics.nearDeathMoments += 1;
    if (fighter.hp > 0 && fighter.speed < 0.5) runtime.idleTicks += 1;
  }
}

function validateFiniteState(runtime: Runtime): void {
  for (const fighter of runtime.fighters) {
    if (![fighter.hp, fighter.position.x, fighter.position.y, fighter.heading, fighter.speed, fighter.knock.x, fighter.knock.y].every(Number.isFinite)) {
      throw new Error(`Non-finite simulation state for '${fighter.definition.id}'`);
    }
    if (Math.abs(fighter.position.x) > BALANCE.arenaHalfWidth || Math.abs(fighter.position.y) > BALANCE.arenaHalfHeight) {
      throw new Error(`Fighter '${fighter.definition.id}' left the arena at tick ${runtime.context.tick}`);
    }
  }
  for (const projectile of runtime.projectiles.values()) {
    const p = projectile.body.translation();
    const v = projectile.body.linvel();
    if (![p.x, p.y, v.x, v.y].every(Number.isFinite)) throw new Error(`Non-finite projectile ${projectile.id}`);
  }
}

function chooseWinner(runtime: Runtime): FighterRuntime {
  const [a, b] = runtime.fighters;
  if (a.hp !== b.hp) return a.hp > b.hp ? a : b;
  if (a.damageDealt !== b.damageDealt) return a.damageDealt > b.damageDealt ? a : b;
  return runtime.context.rng.boolean() ? a : b;
}

function buildReplay(runtime: Runtime, runId: string, winner: FighterRuntime, reason: "knockout" | "decision"): BattleReplay {
  runtime.events.push({ type: "match_ended", tick: runtime.context.tick, time: eventTime(runtime.context), winnerId: winner.definition.id, reason });
  if (runtime.snapshots.at(-1)?.tick !== runtime.context.tick) recordSnapshot(runtime);

  runtime.metrics.durationSeconds = eventTime(runtime.context);
  runtime.metrics.ticks = runtime.context.tick;
  runtime.metrics.averageFighterSeparation = runtime.separationSamples === 0 ? 0 : Number((runtime.separationTotal / runtime.separationSamples).toFixed(5));
  runtime.metrics.idleSeconds = Number((runtime.idleTicks * runtime.context.fixedDeltaSeconds).toFixed(4));

  const [a, b] = runtime.fighters;
  const configurationHashes = { arena: deterministicHash(BALANCE), fighterA: deterministicHash(a.definition), fighterB: deterministicHash(b.definition) };
  const fingerprint = deterministicHash(
    runtime.events
      .filter((event) => event.type === "attack_released" || event.type === "wall_bounce" || event.type === "damage")
      .map((event) => (event.type === "attack_released" ? `${event.fighterId}:${event.attackId}:${event.tick}` : `${event.type}:${event.tick}`)),
  );
  const base = {
    runId, engineVersion: ENGINE_VERSION, configurationHashes, winner: winner.definition.id,
    remainingHp: { [a.definition.id]: Number(a.hp.toFixed(4)), [b.definition.id]: Number(b.hp.toFixed(4)) },
    durationSeconds: runtime.metrics.durationSeconds, events: runtime.events,
    visualEvents: runtime.visualEvents, soundEvents: runtime.soundEvents,
    metrics: runtime.metrics, snapshots: runtime.snapshots, replayFingerprint: fingerprint,
  };
  return { ...base, resultHash: deterministicHash(base) };
}

export async function simulateBattle(options: BattleOptions): Promise<BattleReplay> {
  await initializeRapier();
  const definitionA = getFighter(options.fighterA);
  const definitionB = getFighter(options.fighterB);
  if (definitionA.id === definitionB.id) throw new Error("A fighter cannot battle itself");
  const maxDurationSeconds = options.maxDurationSeconds ?? BALANCE.defaultMaxDurationSeconds;
  if (!Number.isFinite(maxDurationSeconds) || maxDurationSeconds <= 0) throw new Error("Maximum duration must be positive and finite");

  const context = createSimulationContext(options.rng);
  const world = new RAPIER.World({ x: 0, y: 0 });
  world.timestep = context.fixedDeltaSeconds;

  const offset = context.rng.range(-2.4, 2.4);
  const a = createFighter(definitionA, { x: -4.6, y: offset }, 0, 1);
  const b = createFighter(definitionB, { x: 4.6, y: -offset }, Math.PI, -1);

  const metrics: BattleMetrics = {
    durationSeconds: 0, ticks: 0, totalDamage: 0, attacksLaunched: 0, projectileHits: 0,
    shockwaveHits: 0, chargeHits: 0, projectileRicochets: 0, wallBounces: 0, fighterCollisions: 0,
    averageFighterSeparation: 0, longestContinuousOverlapSeconds: 0, leadChanges: 0,
    nearDeathMoments: 0, idleSeconds: 0,
  };
  const runtime: Runtime = {
    world, eventQueue: new RAPIER.EventQueue(true), context, fighters: [a, b],
    projectiles: new Map(), wallColliders: createWalls(world),
    events: [{ type: "match_started", tick: 0, time: 0, fighterA: a.definition.id, fighterB: b.definition.id }],
    snapshots: [], nextEntityId: 1, metrics, maxDurationSeconds,
    separationSamples: 0, separationTotal: 0, currentOverlapSeconds: 0, idleTicks: 0,
    lastLead: undefined, visualEvents: [], soundEvents: [],
  };
  for (const fighter of runtime.fighters) scheduleFirstAttack(runtime, fighter);
  recordSnapshot(runtime);

  const maxTicks = Math.ceil(maxDurationSeconds / context.fixedDeltaSeconds);
  while (context.tick < maxTicks && a.hp > 0 && b.hp > 0) {
    updateAttack(runtime, a);
    updateAttack(runtime, b);
    updateMovement(runtime, a);
    updateMovement(runtime, b);
    containFighter(runtime, a);
    containFighter(runtime, b);
    enforceSeparation(runtime);
    containFighter(runtime, a);
    containFighter(runtime, b);
    resolveChargeContact(runtime, a);
    resolveChargeContact(runtime, b);
    world.step(runtime.eventQueue);
    processProjectileWallEvents(runtime);
    updateProjectiles(runtime);
    resolveProjectileHits(runtime);
    reduceTimers(runtime);
    updateMetrics(runtime);
    validateFiniteState(runtime);
    context.tick += 1;
    if (context.tick % BALANCE.snapshotIntervalTicks === 0) recordSnapshot(runtime);
  }

  const knockout = a.hp <= 0 || b.hp <= 0;
  const winner = knockout ? (a.hp > 0 ? a : b) : chooseWinner(runtime);
  const replay = buildReplay(runtime, options.runId ?? randomUUID(), winner, knockout ? "knockout" : "decision");
  world.free();
  return replay;
}
