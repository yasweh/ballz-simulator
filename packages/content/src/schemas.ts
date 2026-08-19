import { z } from "zod";

const finitePositive = z.number().finite().positive();
const finiteNonNegative = z.number().finite().nonnegative();
const identifier = z.string().regex(/^[a-z0-9-]+$/);

export const VisualMappingSchema = z.object({
  visualAssetId: identifier,
  placeholderRendererId: z.enum([
    "tray", "crate", "orb", "earth", "water", "air", "fire", "pillar", "lane",
    "file", "evidence-block", "coal", "truck", "fuel", "quote", "car", "tax-paper",
    "ring", "ballot", "gavel", "podium", "emblem", "bull", "cone", "shield", "wall",
    "summon", "word", "seal", "disc", "mine", "wave",
  ]),
  finalAssetPath: z.string().min(1).optional(),
  trailEffectId: identifier,
  impactEffectId: identifier,
  wallImpactEffectId: identifier,
  soundFamilyId: identifier,
  signatureSoundId: identifier,
});

/**
 * `shape` decides how one attack cycle is laid out in space, `behavior` decides how each
 * spawned object moves afterwards. Every fighter owns exactly one attack, fired on a fixed
 * cadence, so the pair of enums is what makes a fighter recognisable on screen.
 */
export const AttackShapeSchema = z.enum([
  "spread",
  "ring",
  "stream",
  "lance",
  "shockwave",
  "charge",
  "orbit",
  "mine-line",
]);

export const AttackBehaviorSchema = z.enum(["straight", "homing", "boomerang", "orbit", "mine"]);

export const AttackSchema = z.object({
  id: identifier,
  name: z.string().min(1),
  shape: AttackShapeSchema,
  behavior: AttackBehaviorSchema,
  /** Seconds between the start of one wind-up and the start of the next. */
  intervalSeconds: finitePositive,
  /** Telegraph time before the attack releases. */
  windupSeconds: finiteNonNegative,
  count: z.number().int().min(1).max(12),
  /** Total fan angle for `spread`; ignored by `ring` (always a full circle). */
  spreadRadians: z.number().finite().nonnegative().max(Math.PI * 2).optional(),
  /** Delay between individual spawns for `stream`, `mine-line`, and multi-pulse `shockwave`. */
  burstIntervalSeconds: finitePositive.optional(),
  damage: finiteNonNegative,
  knockback: finiteNonNegative,
  /** Projectile launch speed in arena pixels per second (100 pixels = 1 world unit). */
  speed: finitePositive.optional(),
  radius: finitePositive,
  lifetimeSeconds: finitePositive,
  bounces: z.number().int().min(0).max(6).default(0),
  perTargetHitCap: z.number().int().min(1).max(12).default(1),
  /** `homing` only: how fast a projectile may rotate towards its target, in radians per second. */
  homingTurnRate: finitePositive.optional(),
  /** `boomerang` only: flight time before the projectile turns back towards its owner. */
  returnAfterSeconds: finitePositive.optional(),
  /** `orbit` only. */
  orbitRadius: finitePositive.optional(),
  orbitAngularSpeed: z.number().finite().optional(),
  /** `mine` only: time before a dropped object becomes dangerous. */
  armDelaySeconds: finiteNonNegative.optional(),
  /** `shockwave` and `charge` only: damage radius in arena pixels. */
  blastRadius: finitePositive.optional(),
  /** `charge` only. */
  chargeSpeed: finitePositive.optional(),
  chargeSeconds: finitePositive.optional(),
  visual: VisualMappingSchema,
});

export const FighterSchema = z.object({
  id: identifier,
  displayName: z.string().min(1),
  shortName: z.string().min(1).max(18),
  role: z.enum(["tank", "hybrid", "controller", "ranged"]),
  roleLabel: z.string().min(1),
  /** One-line broadcast strap shown in the lower third. */
  tagline: z.string().min(1).max(72),
  /** Distance the fighter tries to hold from its opponent, in arena pixels. */
  preferredRange: finitePositive,
  portrait: z.object({
    kind: z.literal("placeholder"),
    initials: z.string().min(1).max(3),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    stateAssets: z.object({
      idle: z.string().min(1).optional(),
      moving: z.string().min(1).optional(),
      windup: z.string().min(1).optional(),
      attacking: z.string().min(1).optional(),
      hurt: z.string().min(1).optional(),
    }).default({}),
  }),
  stats: z.object({
    maxHp: finitePositive,
    /** Cruising speed in arena pixels per second. */
    moveSpeed: finitePositive,
    /** Maximum heading change in radians per second. Low values feel heavy, high values feel nimble. */
    turnRate: finitePositive,
    mass: finitePositive,
    radius: finitePositive,
  }),
  attack: AttackSchema,
  safetyNote: z.string().optional(),
});

export type VisualMapping = z.infer<typeof VisualMappingSchema>;
export type AttackShape = z.infer<typeof AttackShapeSchema>;
export type AttackBehavior = z.infer<typeof AttackBehaviorSchema>;
export type AttackDefinition = z.infer<typeof AttackSchema>;
export type FighterDefinition = z.infer<typeof FighterSchema>;
