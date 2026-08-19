import { FighterSchema, type AttackDefinition, type FighterDefinition, type VisualMapping } from "./schemas.js";

type Renderer = VisualMapping["placeholderRendererId"];
type AttackInput = Omit<AttackDefinition, "visual" | "bounces" | "perTargetHitCap"> & {
  bounces?: number;
  perTargetHitCap?: number;
  renderer: Renderer;
  sound: string;
};

function attack({ renderer, sound, ...rest }: AttackInput): Omit<AttackDefinition, "bounces" | "perTargetHitCap"> & { bounces?: number; perTargetHitCap?: number; visual: VisualMapping } {
  return {
    ...rest,
    visual: {
      visualAssetId: `${rest.id}-placeholder`,
      placeholderRendererId: renderer,
      trailEffectId: `${renderer}-trail`,
      impactEffectId: `${renderer}-impact`,
      wallImpactEffectId: `${renderer}-ricochet`,
      soundFamilyId: sound,
      signatureSoundId: `${rest.id}-signature`,
    },
  };
}

/**
 * One attack per fighter. `shape` + `behavior` + cadence is the entire combat identity, so every
 * row below has to read as a different thing on screen: a fan is not a ring, a mine is not a lance.
 */
const roster = [
  {
    id: "prabowo",
    displayName: "Prabowo (Parody)", shortName: "PRABOWO", role: "tank", roleLabel: "Heavy Provisioner",
    tagline: "Logistik berat, dikirim tiga peti sekaligus.",
    preferredRange: 300,
    portrait: { kind: "placeholder", initials: "P", color: "#b8323c", accent: "#f0d9a8" },
    stats: { maxHp: 1240, moveSpeed: 430, turnRate: 2.6, mass: 1.4, radius: 76 },
    attack: attack({
      id: "supply-volley", name: "Supply Volley", shape: "spread", behavior: "straight",
      intervalSeconds: 2.5, windupSeconds: 0.5, count: 3, spreadRadians: 0.5,
      damage: 70, knockback: 300, speed: 640, radius: 30, lifetimeSeconds: 3.4, bounces: 1,
      renderer: "crate", sound: "heavy-projectile-launch",
    }),
  },
  {
    id: "luhut",
    displayName: "Luhut (Parody)", shortName: "LUHUT", role: "controller", roleLabel: "Ring Coordinator",
    tagline: "Semua arah dikoordinasikan sekaligus.",
    preferredRange: 340,
    portrait: { kind: "placeholder", initials: "L", color: "#2f5f8f", accent: "#9fd0e8" },
    stats: { maxHp: 1120, moveSpeed: 470, turnRate: 3.1, mass: 1.15, radius: 72 },
    attack: attack({
      id: "coordination-ring", name: "Coordination Ring", shape: "ring", behavior: "straight",
      intervalSeconds: 3.3, windupSeconds: 0.6, count: 8,
      damage: 98, knockback: 240, speed: 500, radius: 24, lifetimeSeconds: 3.6, bounces: 1,
      renderer: "orb", sound: "light-projectile-launch",
    }),
  },
  {
    id: "jokowi",
    displayName: "Jokowi (Parody)", shortName: "JOKOWI", role: "hybrid", roleLabel: "Tracking Striker",
    tagline: "Pilarnya nyari sendiri ke mana kamu lari.",
    preferredRange: 380,
    portrait: { kind: "placeholder", initials: "J", color: "#7a5230", accent: "#e8c98f" },
    stats: { maxHp: 955, moveSpeed: 560, turnRate: 4.4, mass: 0.95, radius: 68 },
    safetyNote: "Kemampuan adalah mekanik game fiksi.",
    attack: attack({
      id: "blusukan-strike", name: "Blusukan Strike", shape: "lance", behavior: "homing",
      intervalSeconds: 2.3, windupSeconds: 0.42, count: 1,
      damage: 96, knockback: 420, speed: 620, radius: 30, lifetimeSeconds: 3.2,
      homingTurnRate: 2.7,
      renderer: "pillar", sound: "light-projectile-launch",
    }),
  },
  {
    id: "febrie",
    displayName: "Febrie Adriansyah (Parody)", shortName: "FEBRIE", role: "controller", roleLabel: "Dossier Tracker",
    tagline: "Berkasnya nempel, satu per satu.",
    preferredRange: 420,
    portrait: { kind: "placeholder", initials: "FA", color: "#96742a", accent: "#f3e3b4" },
    stats: { maxHp: 1020, moveSpeed: 495, turnRate: 3.6, mass: 1, radius: 70 },
    safetyNote: "Objek bukti bersifat generik dan tidak menyiratkan kepemilikan pribadi.",
    attack: attack({
      id: "case-file-barrage", name: "Case File Barrage", shape: "stream", behavior: "homing",
      intervalSeconds: 3.1, windupSeconds: 0.5, count: 4, burstIntervalSeconds: 0.17,
      damage: 31, knockback: 190, speed: 660, radius: 22, lifetimeSeconds: 3,
      homingTurnRate: 1.9,
      renderer: "file", sound: "paper-flutter",
    }),
  },
  {
    id: "haji-isam",
    displayName: "Haji Isam (Parody)", shortName: "HAJI ISAM", role: "ranged", roleLabel: "Conveyor Zoner",
    tagline: "Sabuk berjalan tidak pernah berhenti.",
    preferredRange: 460,
    portrait: { kind: "placeholder", initials: "HI", color: "#33363b", accent: "#b8bcc4" },
    stats: { maxHp: 1180, moveSpeed: 445, turnRate: 2.7, mass: 1.3, radius: 75 },
    attack: attack({
      id: "coal-conveyor", name: "Coal Conveyor", shape: "stream", behavior: "straight",
      intervalSeconds: 3.4, windupSeconds: 0.66, count: 6, burstIntervalSeconds: 0.11,
      damage: 43, knockback: 210, speed: 560, radius: 22, lifetimeSeconds: 4, bounces: 2,
      renderer: "coal", sound: "coal-impact",
    }),
  },
  {
    id: "bahlil",
    displayName: "Bahlil (Parody)", shortName: "BAHLIL", role: "controller", roleLabel: "Spill Denier",
    tagline: "Tumpahannya melingkar, jangan mepet.",
    preferredRange: 300,
    portrait: { kind: "placeholder", initials: "B", color: "#c06a24", accent: "#f6d69a" },
    stats: { maxHp: 950, moveSpeed: 520, turnRate: 3.8, mass: 0.9, radius: 67 },
    attack: attack({
      id: "fuel-spill", name: "Fuel Spill", shape: "ring", behavior: "mine",
      intervalSeconds: 3.6, windupSeconds: 0.55, count: 6,
      damage: 110, knockback: 260, speed: 240, radius: 34, lifetimeSeconds: 6,
      armDelaySeconds: 0.35,
      renderer: "fuel", sound: "fuel-splash",
    }),
  },
  {
    id: "hasan-nasbi",
    displayName: "Hasan Nasbi (Parody)", shortName: "HASAN NASBI", role: "ranged", roleLabel: "Rapid Briefer",
    tagline: "Lima kutipan per tarikan napas.",
    preferredRange: 480,
    portrait: { kind: "placeholder", initials: "HN", color: "#6f4593", accent: "#d6bdf0" },
    stats: { maxHp: 880, moveSpeed: 590, turnRate: 4.8, mass: 0.8, radius: 65 },
    attack: attack({
      id: "soundbite-fan", name: "Soundbite Fan", shape: "spread", behavior: "straight",
      intervalSeconds: 2.1, windupSeconds: 0.28, count: 5, spreadRadians: 0.95,
      damage: 30, knockback: 150, speed: 800, radius: 20, lifetimeSeconds: 2.8, bounces: 2,
      renderer: "quote", sound: "speech-bubble-pop",
    }),
  },
  {
    id: "rudy-masud",
    displayName: "Rudy Mas'ud (Parody)", shortName: "RUDY MAS'UD", role: "ranged", roleLabel: "Lane Wrecker",
    tagline: "Satu kendaraan, satu garis lurus, telat sedikit habis.",
    preferredRange: 440,
    portrait: { kind: "placeholder", initials: "RM", color: "#2c6b60", accent: "#a5ddd0" },
    stats: { maxHp: 1060, moveSpeed: 460, turnRate: 2.9, mass: 1.1, radius: 72 },
    attack: attack({
      id: "returned-convoy", name: "Returned Convoy", shape: "lance", behavior: "straight",
      intervalSeconds: 3.9, windupSeconds: 0.85, count: 1,
      damage: 186, knockback: 640, speed: 1120, radius: 40, lifetimeSeconds: 2.4,
      renderer: "car", sound: "vehicle-approach",
    }),
  },
  {
    id: "sudewo",
    displayName: "Sudewo (Parody)", shortName: "SUDEWO", role: "controller", roleLabel: "Return Assessor",
    tagline: "Surat yang dilempar selalu balik lagi.",
    preferredRange: 360,
    portrait: { kind: "placeholder", initials: "S", color: "#6d5a41", accent: "#ddcaa8" },
    stats: { maxHp: 1140, moveSpeed: 440, turnRate: 2.8, mass: 1.25, radius: 74 },
    attack: attack({
      id: "assessment-boomerang", name: "Assessment Boomerang", shape: "spread", behavior: "boomerang",
      intervalSeconds: 2.9, windupSeconds: 0.45, count: 2, spreadRadians: 0.38,
      damage: 58, knockback: 250, speed: 620, radius: 24, lifetimeSeconds: 2.6,
      returnAfterSeconds: 0.7, perTargetHitCap: 2,
      renderer: "tax-paper", sound: "paper-flutter",
    }),
  },
  {
    id: "hotman-paris",
    displayName: "Hotman Paris (Parody)", shortName: "HOTMAN PARIS", role: "hybrid", roleLabel: "Recall Counter",
    tagline: "Cincinnya keluar, lalu menagih balik.",
    preferredRange: 330,
    portrait: { kind: "placeholder", initials: "HP", color: "#a8842c", accent: "#f5e0a3" },
    stats: { maxHp: 1000, moveSpeed: 540, turnRate: 4.1, mass: 1, radius: 70 },
    attack: attack({
      id: "objection-rings", name: "Objection Rings", shape: "ring", behavior: "boomerang",
      intervalSeconds: 2.5, windupSeconds: 0.48, count: 4,
      damage: 84, knockback: 260, speed: 580, radius: 26, lifetimeSeconds: 2.8,
      returnAfterSeconds: 0.62, perTargetHitCap: 2,
      renderer: "ring", sound: "boomerang-return",
    }),
  },
  {
    id: "sufmi-dasco",
    displayName: "Sufmi Dasco (Parody)", shortName: "SUFMI DASCO", role: "hybrid", roleLabel: "Triple Gaveller",
    tagline: "Ketuk palu tiga kali, ruangan langsung kosong.",
    preferredRange: 250,
    portrait: { kind: "placeholder", initials: "SD", color: "#3c5578", accent: "#b3c8e4" },
    stats: { maxHp: 1090, moveSpeed: 505, turnRate: 3.5, mass: 1.1, radius: 72 },
    attack: attack({
      id: "gavel-shockwave", name: "Gavel Shockwave", shape: "shockwave", behavior: "straight",
      intervalSeconds: 2.8, windupSeconds: 0.6, count: 3, burstIntervalSeconds: 0.3,
      damage: 93, knockback: 460, radius: 30, lifetimeSeconds: 0.45, blastRadius: 370,
      renderer: "gavel", sound: "gavel-slam",
    }),
  },
  {
    id: "puan",
    displayName: "Puan Maharani (Parody)", shortName: "PUAN", role: "controller", roleLabel: "Plenary Pulse",
    tagline: "Sekali sidang dibuka, seluruh ruangan terdorong.",
    preferredRange: 270,
    portrait: { kind: "placeholder", initials: "PM", color: "#a52f48", accent: "#f2b8c4" },
    stats: { maxHp: 1120, moveSpeed: 480, turnRate: 3.2, mass: 1, radius: 70 },
    attack: attack({
      id: "plenary-pulse", name: "Plenary Pulse", shape: "shockwave", behavior: "straight",
      intervalSeconds: 2.8, windupSeconds: 0.9, count: 1,
      damage: 202, knockback: 700, radius: 40, lifetimeSeconds: 0.6, blastRadius: 500,
      renderer: "wave", sound: "shockwave-burst",
    }),
  },
  {
    id: "megawati",
    displayName: "Megawati (Parody)", shortName: "MEGAWATI", role: "tank", roleLabel: "Charging Commander",
    tagline: "Kalau sudah ancang-ancang, minggir.",
    preferredRange: 280,
    portrait: { kind: "placeholder", initials: "M", color: "#a02730", accent: "#f0c3a0" },
    stats: { maxHp: 1360, moveSpeed: 425, turnRate: 2.4, mass: 1.45, radius: 78 },
    attack: attack({
      id: "banteng-charge", name: "Banteng Charge", shape: "charge", behavior: "straight",
      intervalSeconds: 4.5, windupSeconds: 0.8, count: 1,
      damage: 177, knockback: 760, radius: 40, lifetimeSeconds: 0.6,
      blastRadius: 195, chargeSpeed: 1240, chargeSeconds: 0.55,
      renderer: "bull", sound: "charge-impact",
    }),
  },
  {
    id: "listyo-sigit",
    displayName: "Listyo Sigit (Parody)", shortName: "LISTYO SIGIT", role: "controller", roleLabel: "Lane Closer",
    tagline: "Kerucutnya dipasang lurus ke arah kamu.",
    preferredRange: 390,
    portrait: { kind: "placeholder", initials: "LS", color: "#6b6034", accent: "#dcd39c" },
    stats: { maxHp: 1130, moveSpeed: 500, turnRate: 3.4, mass: 1.15, radius: 72 },
    attack: attack({
      id: "cone-minefield", name: "Cone Minefield", shape: "mine-line", behavior: "mine",
      intervalSeconds: 3.5, windupSeconds: 0.5, count: 5, burstIntervalSeconds: 0.09,
      damage: 66, knockback: 300, speed: 300, radius: 28, lifetimeSeconds: 6.5,
      armDelaySeconds: 0.3,
      renderer: "cone", sound: "mine-arm",
    }),
  },
  {
    id: "sjafrie",
    displayName: "Sjafrie Sjamsoeddin (Parody)", shortName: "SJAFRIE", role: "tank", roleLabel: "Orbit Guard",
    tagline: "Perisainya berputar, tidak perlu dilempar.",
    preferredRange: 230,
    portrait: { kind: "placeholder", initials: "SS", color: "#3f6b52", accent: "#aed7ba" },
    stats: { maxHp: 1360, moveSpeed: 435, turnRate: 2.5, mass: 1.5, radius: 79 },
    attack: attack({
      id: "shield-orbit", name: "Shield Orbit", shape: "orbit", behavior: "orbit",
      intervalSeconds: 4.8, windupSeconds: 0.4, count: 3,
      damage: 51, knockback: 320, radius: 28, lifetimeSeconds: 5.5,
      orbitRadius: 155, orbitAngularSpeed: 3.1, perTargetHitCap: 3,
      renderer: "disc", sound: "orbit-hum",
    }),
  },
] as const;

export const fighterList: readonly FighterDefinition[] = roster.map((definition) => FighterSchema.parse(definition));
export const fighters: ReadonlyMap<string, FighterDefinition> = new Map(fighterList.map((fighter) => [fighter.id, fighter]));

export function getFighter(id: string): FighterDefinition {
  const fighter = fighters.get(id);
  if (fighter === undefined) throw new Error(`Unknown fighter '${id}'. Available fighters: ${[...fighters.keys()].join(", ")}`);
  return fighter;
}
