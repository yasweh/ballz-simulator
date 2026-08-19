import type { Rng } from "./rng.js";

export const ENGINE_VERSION = "1.0.0";

export interface BattleOptions {
  fighterA: string;
  fighterB: string;
  maxDurationSeconds?: number;
  rng?: Rng;
  runId?: string;
}

export interface VectorSnapshot {
  x: number;
  y: number;
}

export interface VisualParameters {
  visualAssetId: string;
  placeholderRendererId: string;
  trailEffectId: string;
  impactEffectId: string;
  wallImpactEffectId: string;
  rotation: number;
  scale: number;
  variant: number;
}

export interface SoundParameters {
  familyId: string;
  signatureId?: string;
  variation: number;
  gain: number;
}

export type FighterActionState = "idle" | "moving" | "windup" | "attacking" | "hurt";

export interface FighterSnapshot {
  id: string;
  hp: number;
  maxHp: number;
  position: VectorSnapshot;
  velocity: VectorSnapshot;
  /** Facing angle in radians. Follows the steering heading, not the raw velocity. */
  heading: number;
  /** Seconds left in the current wind-up, so the preview can draw a telegraph ramp. */
  windupRemaining: number;
  actionState: FighterActionState;
}

export type ProjectileBehavior = "straight" | "homing" | "boomerang" | "orbit" | "mine";

export interface ProjectileSnapshot {
  id: number;
  ownerId: string;
  attackId: string;
  behavior: ProjectileBehavior;
  radius: number;
  position: VectorSnapshot;
  velocity: VectorSnapshot;
  rotation: number;
  bouncesRemaining: number;
  /** Mines are inert while they arm; everything else is always armed. */
  armed: boolean;
  visual: VisualParameters;
}

export interface ArenaSnapshot {
  halfWidth: number;
  halfHeight: number;
}

export interface BattleSnapshot {
  tick: number;
  time: number;
  fighters: [FighterSnapshot, FighterSnapshot];
  projectiles: ProjectileSnapshot[];
  arena: ArenaSnapshot;
}

interface EventBase {
  tick: number;
  time: number;
}

export type BattleEvent =
  | (EventBase & { type: "match_started"; fighterA: string; fighterB: string })
  | (EventBase & {
      type: "attack_windup";
      fighterId: string;
      attackId: string;
      shape: string;
      durationSeconds: number;
      position: VectorSnapshot;
      aim: VectorSnapshot;
      visual: VisualParameters;
      sound: SoundParameters;
    })
  | (EventBase & {
      type: "attack_released";
      fighterId: string;
      attackId: string;
      shape: string;
      position: VectorSnapshot;
      aim: VectorSnapshot;
      visual: VisualParameters;
      sound: SoundParameters;
    })
  | (EventBase & {
      type: "projectile_launched";
      projectileId: number;
      ownerId: string;
      attackId: string;
      burstIndex: number;
      burstCount: number;
      position: VectorSnapshot;
      visual: VisualParameters;
    })
  | (EventBase & {
      type: "shockwave";
      fighterId: string;
      attackId: string;
      position: VectorSnapshot;
      radius: number;
      pulseIndex: number;
      durationSeconds: number;
      visual: VisualParameters;
      sound: SoundParameters;
    })
  | (EventBase & {
      type: "charge";
      fighterId: string;
      attackId: string;
      from: VectorSnapshot;
      aim: VectorSnapshot;
      durationSeconds: number;
      visual: VisualParameters;
      sound: SoundParameters;
    })
  | (EventBase & {
      type: "damage";
      sourceId: string;
      targetId: string;
      amount: number;
      remainingHp: number;
      cause: "projectile" | "shockwave" | "charge" | "collision";
      heavy: boolean;
      position: VectorSnapshot;
      sound: SoundParameters;
    })
  | (EventBase & { type: "fighter_collision"; fighterA: string; fighterB: string; speed: number; position: VectorSnapshot; sound: SoundParameters })
  | (EventBase & { type: "wall_bounce"; fighterId: string; speed: number; normal: VectorSnapshot; position: VectorSnapshot; sound: SoundParameters })
  | (EventBase & { type: "projectile_ricochet"; projectileId: number; attackId: string; position: VectorSnapshot; sound: SoundParameters })
  | (EventBase & { type: "projectile_expired"; projectileId: number; attackId: string; position: VectorSnapshot })
  | (EventBase & { type: "fighter_defeated"; fighterId: string })
  | (EventBase & { type: "match_ended"; winnerId: string; reason: "knockout" | "decision" });

export interface BattleMetrics {
  durationSeconds: number;
  ticks: number;
  totalDamage: number;
  attacksLaunched: number;
  projectileHits: number;
  shockwaveHits: number;
  chargeHits: number;
  projectileRicochets: number;
  wallBounces: number;
  fighterCollisions: number;
  averageFighterSeparation: number;
  longestContinuousOverlapSeconds: number;
  leadChanges: number;
  nearDeathMoments: number;
  idleSeconds: number;
}

export interface BattleReplay {
  runId: string;
  engineVersion: string;
  configurationHashes: {
    arena: string;
    fighterA: string;
    fighterB: string;
  };
  winner: string;
  remainingHp: Record<string, number>;
  durationSeconds: number;
  events: BattleEvent[];
  visualEvents: Array<{ tick: number; parameters: VisualParameters }>;
  soundEvents: Array<{ tick: number; parameters: SoundParameters }>;
  metrics: BattleMetrics;
  snapshots: BattleSnapshot[];
  replayFingerprint: string;
  resultHash: string;
}

export interface BatchSimulationOptions {
  fighterA: string;
  fighterB: string;
  battleCount: number;
  workerCount?: number;
}

export interface RankedBattle {
  rank: number;
  hpDifference: number;
  dramaScore: number;
  replay: BattleReplay;
}

export interface BatchSimulationResult {
  fighterA: string;
  fighterB: string;
  battleCount: number;
  workerCount: number;
  elapsedMilliseconds: number;
  winnerCounts: Record<string, number>;
  rejectedForOverlap: number;
  topBattles: RankedBattle[];
}
