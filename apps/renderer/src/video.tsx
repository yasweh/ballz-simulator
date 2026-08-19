import { fighterList } from "@republic-rumble/content";
import type { BattleEvent, BattleReplay, BattleSnapshot, ProjectileSnapshot } from "@republic-rumble/sim";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, interpolate, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND, THEME } from "./theme";

export interface SfxManifest { families: Record<string, string[]>; signatures: Record<string, string>; }
export type VideoProps = { replay: BattleReplay; sfxManifest: SfxManifest } & Record<string, unknown>;

const ARENA = { left: 42, top: 372, size: 996 };
const WORLD_VIEW = 16;
type Camera = { x: number; y: number; zoom: number };
type Interpolated = { first: BattleSnapshot; second: BattleSnapshot; ratio: number };

const mix = (a: number, b: number, ratio: number): number => a + (b - a) * ratio;
const shortName = (id: string | undefined): string => fighterList.find((fighter) => fighter.id === id)?.shortName ?? "FIGHTER";
const definitionOf = (id: string | undefined) => fighterList.find((fighter) => fighter.id === id);

function snapshotsAt(replay: BattleReplay, time: number): Interpolated | undefined {
  const snapshots = replay.snapshots;
  if (snapshots.length === 0) return undefined;
  let index = 0;
  while (index < snapshots.length - 1 && (snapshots[index + 1]?.time ?? Infinity) <= time) index += 1;
  const first = snapshots[index] ?? snapshots[0];
  if (first === undefined) return undefined;
  const second = snapshots[Math.min(index + 1, snapshots.length - 1)] ?? first;
  return { first, second, ratio: Math.min(1, Math.max(0, (time - first.time) / Math.max(0.000001, second.time - first.time))) };
}

function cameraFor(state: Interpolated, active: boolean): Camera {
  const pairs = state.first.fighters.map((fighter, index) => ({ first: fighter, second: state.second.fighters[index] ?? fighter }));
  const alive = pairs.filter(({ first }) => first.hp > 0);
  const tracked = alive.length === 0 ? pairs : alive;
  const centerX = tracked.reduce((sum, item) => sum + mix(item.first.position.x, item.second.position.x, state.ratio), 0) / tracked.length;
  const centerY = tracked.reduce((sum, item) => sum + mix(item.first.position.y, item.second.position.y, state.ratio), 0) / tracked.length;
  const zoom = active ? 1.18 : 1.08;
  const half = WORLD_VIEW / zoom / 2;
  return { x: Math.max(-8 + half, Math.min(8 - half, centerX)), y: Math.max(-13 + half, Math.min(13 - half, centerY)), zoom };
}

function worldPoint(x: number, y: number, camera: Camera): { left: number; top: number } {
  const view = WORLD_VIEW / camera.zoom;
  return { left: ((x - camera.x) / view + 0.5) * ARENA.size, top: ((camera.y - y) / view + 0.5) * ARENA.size };
}
const worldScale = (camera: Camera): number => ARENA.size / (WORLD_VIEW / camera.zoom);

// ---------------------------------------------------------------------------------------------
// Arena entities
// ---------------------------------------------------------------------------------------------

function Projectile({ projectile, camera }: { projectile: ProjectileSnapshot; camera: Camera }): React.JSX.Element {
  const renderer = projectile.visual.placeholderRendererId;
  const point = worldPoint(projectile.position.x, projectile.position.y, camera);
  const size = Math.max(18, projectile.radius * worldScale(camera) * 2);
  const base: React.CSSProperties = {
    position: "absolute", left: point.left - size / 2, top: point.top - size / 2,
    width: size, height: size, transform: `rotate(${projectile.rotation}rad)`,
  };

  if (renderer === "fuel" || renderer === "cone") {
    // Mines read as a target ring: dashed and dim while arming, solid and hot once live.
    const live = projectile.armed;
    return <div style={{ ...base, borderRadius: renderer === "cone" ? 6 : "50%", border: `${live ? 5 : 3}px ${live ? "solid" : "dashed"} ${live ? THEME.gold : THEME.muted}`, background: live ? "#e3b55c33" : "#93a6c218", boxShadow: live ? `0 0 ${String(size * 0.5)}px #e3b55c66` : "none" }} />;
  }
  if (renderer === "disc" || renderer === "ring") {
    return <div style={{ ...base, borderRadius: "50%", border: `6px solid ${THEME.cream}`, background: "#f3ead922", boxShadow: "0 0 22px #f3ead955" }} />;
  }
  if (renderer === "car") {
    return <div style={{ ...base, width: size * 1.9, left: point.left - size * 0.95, borderRadius: 8, background: `linear-gradient(180deg,${THEME.cream} 0 42%,${THEME.panel} 43%)`, border: `3px solid ${THEME.gold}`, boxShadow: "0 0 30px #d1333f88" }} />;
  }
  if (renderer === "crate") {
    return <div style={{ ...base, borderRadius: 4, background: `repeating-linear-gradient(45deg,${THEME.gold} 0 8px,#b8873a 8px 16px)`, border: `3px solid ${THEME.ink}` }} />;
  }
  if (renderer === "file" || renderer === "tax-paper") {
    return <div style={{ ...base, borderRadius: 3, background: `repeating-linear-gradient(${THEME.cream} 0 5px,#c8bda6 5px 7px)`, border: `2px solid ${THEME.ink}` }} />;
  }
  if (renderer === "coal") {
    return <div style={{ ...base, borderRadius: 7, background: "linear-gradient(135deg,#5c626c,#14181f)", border: `2px solid ${THEME.line}` }} />;
  }
  if (renderer === "quote") {
    return <div style={{ ...base, borderRadius: "50% 50% 50% 6px", background: THEME.cream, border: `3px solid ${THEME.red}` }} />;
  }
  if (renderer === "pillar") {
    return <div style={{ ...base, width: size * 1.7, left: point.left - size * 0.85, height: size * 0.7, top: point.top - size * 0.35, borderRadius: 5, background: `linear-gradient(90deg,${THEME.gold},${THEME.cream})`, boxShadow: `0 0 26px ${THEME.gold}` }} />;
  }
  return <div style={{ ...base, borderRadius: "50%", background: `radial-gradient(circle at 34% 30%,${THEME.cream},${THEME.gold} 45%,#8a5f1d)`, boxShadow: `0 0 24px ${THEME.gold}aa` }} />;
}

type ShockwaveEvent = Extract<BattleEvent, { type: "shockwave" }>;
function Shockwave({ event, color, fps, camera }: { event: ShockwaveEvent; color: string; fps: number; camera: Camera }): React.JSX.Element {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, event.durationSeconds * fps));
  const point = worldPoint(event.position.x, event.position.y, camera);
  const full = event.radius * worldScale(camera) * 2;
  const size = interpolate(progress, [0, 1], [full * 0.25, full]);
  const opacity = interpolate(progress, [0, 0.6, 1], [1, 0.6, 0]);
  return <div style={{ position: "absolute", left: point.left - size / 2, top: point.top - size / 2, width: size, height: size, borderRadius: "50%", border: `${Math.max(6, 20 * (1 - progress))}px solid ${color}`, opacity, boxShadow: `0 0 60px ${color}`, zIndex: 160, pointerEvents: "none" }} />;
}

type ChargeEvent = Extract<BattleEvent, { type: "charge" }>;
function Charge({ event, color, fps, camera }: { event: ChargeEvent; color: string; fps: number; camera: Camera }): React.JSX.Element {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, event.durationSeconds * fps));
  const point = worldPoint(event.from.x, event.from.y, camera);
  const length = 260 * (0.4 + progress);
  return <div style={{ position: "absolute", left: point.left, top: point.top - 26, width: length, height: 52, transformOrigin: "0 50%", transform: `rotate(${Math.atan2(-event.aim.y, event.aim.x)}rad)`, background: `linear-gradient(90deg,${color}dd,transparent)`, opacity: 1 - progress, zIndex: 150, pointerEvents: "none" }} />;
}

type WindupEvent = Extract<BattleEvent, { type: "attack_windup" }>;
function Windup({ event, color, fps, camera }: { event: WindupEvent; color: string; fps: number; camera: Camera }): React.JSX.Element {
  const frame = useCurrentFrame();
  const progress = Math.min(1, frame / Math.max(1, event.durationSeconds * fps));
  const point = worldPoint(event.position.x, event.position.y, camera);
  const size = interpolate(progress, [0, 1], [230, 140]);
  return <div style={{ position: "absolute", left: point.left - size / 2, top: point.top - size / 2, width: size, height: size, borderRadius: "50%", border: `5px dashed ${color}`, opacity: 0.35 + progress * 0.55, zIndex: 90, pointerEvents: "none" }} />;
}

// ---------------------------------------------------------------------------------------------
// Broadcast furniture
// ---------------------------------------------------------------------------------------------

function VoteBar({ id, hp, maxHp, align }: { id: string; hp: number; maxHp: number; align: "left" | "right" }): React.JSX.Element {
  const definition = definitionOf(id);
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  const color = definition?.portrait.color ?? THEME.gold;
  return <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: align === "left" ? "flex-start" : "flex-end", gap: 14 }}>
      <span style={{ order: align === "left" ? 0 : 2, width: 22, height: 22, background: color, border: `2px solid ${THEME.cream}` }} />
      <strong style={{ order: 1, fontSize: 40, letterSpacing: 1, color: THEME.cream }}>{shortName(id)}</strong>
      <span style={{ order: align === "left" ? 2 : 0, fontSize: 36, fontWeight: 900, color: THEME.gold, fontVariantNumeric: "tabular-nums" }}>{Math.round(hp)}</span>
    </div>
    <div style={{ position: "relative", height: 20, background: THEME.line, border: `2px solid ${THEME.panel}` }}>
      <div style={{ position: "absolute", top: 0, bottom: 0, [align]: 0, width: `${String(ratio * 100)}%`, background: ratio > 0.28 ? color : THEME.red }} />
    </div>
  </div>;
}

export function RumbleVideo({ replay, sfxManifest }: VideoProps): React.JSX.Element {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const state = snapshotsAt(replay, time);
  const first = state?.first;
  const second = state?.second;
  const ratio = state?.ratio ?? 0;
  const active = first?.fighters.some((fighter) => fighter.actionState === "attacking" || fighter.actionState === "windup") ?? false;
  const camera = state === undefined ? { x: 0, y: 0, zoom: 1.08 } : cameraFor(state, active);

  const fighterA = first?.fighters[0];
  const fighterB = first?.fighters[1];
  const leader = fighterA !== undefined && fighterB !== undefined && fighterB.hp / fighterB.maxHp > fighterA.hp / fighterA.maxHp ? fighterB : fighterA;
  const leaderDefinition = definitionOf(leader?.id);
  const eventColor = (id: string): string => definitionOf(id)?.portrait.color ?? THEME.gold;

  return <AbsoluteFill style={{ background: `linear-gradient(180deg,${THEME.studio} 0%,${THEME.ink} 62%,#050a13 100%)`, color: THEME.cream, fontFamily: "Arial, Helvetica, sans-serif" }}>
    <div style={{ position: "absolute", inset: 0, opacity: 0.5, background: `repeating-linear-gradient(90deg,transparent 0 78px,${THEME.line}22 78px 79px)` }} />

    {/* Masthead */}
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 8, background: THEME.gold }} />
    <div style={{ position: "absolute", top: 54, left: 42, right: 42, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <span style={{ display: "grid", placeItems: "center", width: 66, height: 66, background: THEME.red, color: THEME.cream, fontSize: 30, fontWeight: 900, letterSpacing: -1 }}>RR</span>
        <div>
          <div style={{ fontSize: 52, fontWeight: 900, letterSpacing: 3, lineHeight: 1 }}>{BRAND.name}</div>
          <div style={{ marginTop: 7, fontSize: 19, letterSpacing: 5, color: THEME.muted }}>{BRAND.disclosure}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 18px", border: `2px solid ${THEME.red}` }}>
        <span style={{ width: 13, height: 13, borderRadius: "50%", background: THEME.red }} />
        <span style={{ fontSize: 21, fontWeight: 900, letterSpacing: 3 }}>{BRAND.segment}</span>
      </div>
    </div>

    {/* Scoreboard */}
    <div style={{ position: "absolute", top: 186, left: 42, right: 42, display: "grid", gridTemplateColumns: "1fr 96px 1fr", gap: 26, alignItems: "center" }}>
      {fighterA !== undefined && <VoteBar id={fighterA.id} hp={mix(fighterA.hp, second?.fighters[0]?.hp ?? fighterA.hp, ratio)} maxHp={fighterA.maxHp} align="left" />}
      <div style={{ textAlign: "center", fontSize: 42, fontWeight: 900, color: THEME.muted }}>VS</div>
      {fighterB !== undefined && <VoteBar id={fighterB.id} hp={mix(fighterB.hp, second?.fighters[1]?.hp ?? fighterB.hp, ratio)} maxHp={fighterB.maxHp} align="right" />}
    </div>
    <div style={{ position: "absolute", top: 316, left: 42, right: 42, height: 2, background: THEME.line }} />
    <div style={{ position: "absolute", top: 330, left: 42, right: 42, display: "flex", justifyContent: "space-between", fontSize: 19, letterSpacing: 4, color: THEME.muted }}>
      <span>{definitionOf(fighterA?.id)?.roleLabel.toUpperCase() ?? ""}</span>
      <span>{`T+${time.toFixed(1)}s`}</span>
      <span>{definitionOf(fighterB?.id)?.roleLabel.toUpperCase() ?? ""}</span>
    </div>

    {/* Arena */}
    <div style={{ position: "absolute", left: ARENA.left - 6, top: ARENA.top - 6, width: ARENA.size + 12, height: ARENA.size + 12, border: `3px solid ${THEME.gold}` }} />
    <div style={{ position: "absolute", left: ARENA.left, top: ARENA.top, width: ARENA.size, height: ARENA.size, background: THEME.arena, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: `repeating-linear-gradient(0deg,transparent 0 82px,${THEME.line}55 82px 83px),repeating-linear-gradient(90deg,transparent 0 82px,${THEME.line}55 82px 83px)` }} />
      <div style={{ position: "absolute", left: "50%", top: "50%", width: 300, height: 300, marginLeft: -150, marginTop: -150, borderRadius: "50%", border: `2px solid ${THEME.line}` }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 62, textAlign: "center", fontSize: 46, fontWeight: 900, letterSpacing: 9, color: THEME.cream, opacity: 0.1 }}>{BRAND.handle}</div>

      {replay.events.filter((event): event is WindupEvent => event.type === "attack_windup").map((event, index) => (
        <Sequence key={`windup-${String(index)}`} from={Math.round(event.time * fps)} durationInFrames={Math.max(1, Math.ceil(event.durationSeconds * fps))} layout="none">
          <Windup event={event} color={eventColor(event.fighterId)} fps={fps} camera={camera} />
        </Sequence>
      ))}

      {first?.projectiles.map((projectile) => {
        const next = second?.projectiles.find((entry) => entry.id === projectile.id) ?? projectile;
        return <Projectile key={projectile.id} camera={camera} projectile={{ ...projectile, position: { x: mix(projectile.position.x, next.position.x, ratio), y: mix(projectile.position.y, next.position.y, ratio) } }} />;
      })}

      {first?.fighters.map((fighter, index) => {
        const next = second?.fighters[index] ?? fighter;
        const definition = definitionOf(fighter.id);
        const point = worldPoint(mix(fighter.position.x, next.position.x, ratio), mix(fighter.position.y, next.position.y, ratio), camera);
        const actionState = ratio < 0.5 ? fighter.actionState : next.actionState;
        const asset = definition?.portrait.stateAssets[actionState];
        const size = Math.max(70, (definition?.stats.radius ?? 70) / 100 * worldScale(camera) * 2);
        const scale = actionState === "attacking" ? 1.12 : actionState === "hurt" ? 0.9 : 1;
        const ring = actionState === "windup" ? definition?.portrait.accent ?? THEME.gold : actionState === "attacking" ? THEME.gold : actionState === "hurt" ? THEME.red : THEME.cream;
        return <div key={fighter.id} style={{ position: "absolute", left: point.left - size / 2, top: point.top - size / 2, width: size, height: size, transform: `scale(${String(scale)})` }}>
          <div style={{ width: "100%", height: "100%", borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", background: definition?.portrait.color ?? THEME.panel, border: `7px solid ${ring}`, boxShadow: `0 0 34px ${ring}66`, fontSize: size * 0.34, fontWeight: 900, color: THEME.cream }}>
            {asset === undefined ? definition?.portrait.initials : <Img src={staticFile(asset)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
          </div>
          {fighter.hp <= 0 && <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#050a1399" }} />}
        </div>;
      })}

      {replay.events.filter((event): event is ChargeEvent => event.type === "charge").map((event, index) => (
        <Sequence key={`charge-${String(index)}`} from={Math.round(event.time * fps)} durationInFrames={Math.max(1, Math.ceil(event.durationSeconds * fps))} layout="none">
          <Charge event={event} color={eventColor(event.fighterId)} fps={fps} camera={camera} />
        </Sequence>
      ))}
      {replay.events.filter((event): event is ShockwaveEvent => event.type === "shockwave").map((event, index) => (
        <Sequence key={`shock-${String(index)}`} from={Math.round(event.time * fps)} durationInFrames={Math.max(2, Math.ceil(event.durationSeconds * fps * 1.6))} layout="none">
          <Shockwave event={event} color={eventColor(event.fighterId)} fps={fps} camera={camera} />
        </Sequence>
      ))}
    </div>

    {/* Lower third */}
    <div style={{ position: "absolute", top: 1412, left: 42, right: 42, display: "flex", border: `2px solid ${THEME.line}`, background: `${THEME.panel}dd` }}>
      <div style={{ width: 15, background: leaderDefinition?.portrait.color ?? THEME.red }} />
      <div style={{ flex: 1, padding: "22px 28px" }}>
        <div style={{ fontSize: 20, letterSpacing: 5, color: THEME.gold }}>MEMIMPIN · {leaderDefinition?.roleLabel.toUpperCase() ?? "—"}</div>
        <div style={{ marginTop: 10, fontSize: 40, fontWeight: 900, letterSpacing: 1 }}>{shortName(leader?.id)}</div>
        <div style={{ marginTop: 8, fontSize: 24, color: THEME.muted }}>{leaderDefinition?.tagline ?? ""}</div>
      </div>
      <div style={{ padding: "22px 28px", borderLeft: `2px solid ${THEME.line}`, textAlign: "right" }}>
        <div style={{ fontSize: 20, letterSpacing: 4, color: THEME.muted }}>SERANGAN</div>
        <div style={{ marginTop: 10, fontSize: 30, fontWeight: 900, color: THEME.cream }}>{leaderDefinition?.attack.name.toUpperCase() ?? ""}</div>
        <div style={{ marginTop: 8, fontSize: 21, color: THEME.gold }}>TIAP {leaderDefinition?.attack.intervalSeconds.toFixed(1) ?? "0"}s</div>
      </div>
    </div>

    {/* Running tally strip */}
    <div style={{ position: "absolute", top: 1626, left: 42, right: 42, display: "grid", gridTemplateColumns: "repeat(4,1fr)", border: `2px solid ${THEME.line}` }}>
      {([["DURASI", `${time.toFixed(1)}s`], ["SERANGAN", String(replay.events.filter((event) => event.type === "attack_released" && event.time <= time).length)], ["KENA", String(replay.events.filter((event) => event.type === "damage" && event.time <= time).length)], ["PANTULAN", String(replay.events.filter((event) => event.type === "wall_bounce" && event.time <= time).length)]] as const).map(([label, value], index) => (
        <div key={label} style={{ padding: "18px 22px", borderLeft: index === 0 ? "none" : `2px solid ${THEME.line}` }}>
          <div style={{ fontSize: 18, letterSpacing: 4, color: THEME.muted }}>{label}</div>
          <div style={{ marginTop: 8, fontSize: 34, fontWeight: 900, color: THEME.gold, fontVariantNumeric: "tabular-nums" }}>{value}</div>
        </div>
      ))}
    </div>

    {/* Footer */}
    <div style={{ position: "absolute", left: 42, right: 42, bottom: 60, borderTop: `2px solid ${THEME.line}`, paddingTop: 20, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 21, color: THEME.muted, letterSpacing: 2 }}>{BRAND.disclosureLong}</span>
      <span style={{ fontSize: 19, color: THEME.line, letterSpacing: 3 }}>ENGINE {replay.engineVersion} · {replay.runId.slice(0, 8).toUpperCase()}</span>
    </div>

    {replay.soundEvents.map(({ tick, parameters }, index) => {
      const family = sfxManifest.families[parameters.familyId];
      const signature = parameters.signatureId === undefined ? undefined : sfxManifest.signatures[parameters.signatureId];
      const source = signature ?? family?.[parameters.variation % Math.max(1, family.length)];
      if (source === undefined) return null;
      return <Sequence key={`${String(tick)}-${parameters.familyId}-${String(index)}`} from={Math.round((tick / 60) * fps)} layout="none"><Audio src={staticFile(source)} volume={parameters.gain} /></Sequence>;
    })}
  </AbsoluteFill>;
}
