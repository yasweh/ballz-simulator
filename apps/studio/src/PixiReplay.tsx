import { Application, Container, Graphics, Text } from "pixi.js";
import { useEffect, useRef, useState } from "react";
import { fighterList } from "@republic-rumble/content";
import type { BattleReplay, FighterSnapshot, ProjectileSnapshot } from "@republic-rumble/sim";
import { BRAND, hexOf, THEME } from "./theme.js";

interface Props { replay: BattleReplay; playing: boolean; restartToken: number; }
interface FighterView { root: Container; body: Graphics; telegraph: Graphics; initials: Text; label: Text; hp: Text; }

const WORLD = 16;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

export function clampDisplayedHp(hp: number, maxHp: number): number { return Math.round(Math.max(0, Math.min(maxHp, hp))); }
/** 0 when a wind-up has just started, 1 the instant it releases. Drives the telegraph ring. */
export function windupProgress(remainingSeconds: number, totalSeconds: number): number {
  if (totalSeconds <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - remainingSeconds / totalSeconds));
}

function interp(a: FighterSnapshot, b: FighterSnapshot | undefined, t: number): FighterSnapshot {
  const next = b ?? a;
  return {
    ...a,
    actionState: t < 0.5 ? a.actionState : next.actionState,
    hp: mix(a.hp, next.hp, t), maxHp: a.maxHp,
    heading: a.heading, windupRemaining: mix(a.windupRemaining, next.windupRemaining, t),
    position: { x: mix(a.position.x, next.position.x, t), y: mix(a.position.y, next.position.y, t) },
    velocity: { x: mix(a.velocity.x, next.velocity.x, t), y: mix(a.velocity.y, next.velocity.y, t) },
  };
}

function projectileColor(projectile: ProjectileSnapshot): number {
  const id = projectile.visual.placeholderRendererId;
  if (id === "coal") return 0x4a5058;
  if (id === "file" || id === "tax-paper" || id === "quote") return THEME.cream;
  if (id === "car") return THEME.red;
  if (id === "fuel" || id === "cone") return projectile.armed ? THEME.gold : THEME.muted;
  if (id === "disc" || id === "ring") return THEME.cream;
  return THEME.gold;
}

export default function PixiReplay({ replay, playing, restartToken }: Props): React.JSX.Element {
  const hostRef = useRef<HTMLDivElement>(null!);
  const playingRef = useRef(playing);
  const [setupError, setSetupError] = useState<string | null>(null);
  playingRef.current = playing;

  useEffect(() => {
    setSetupError(null);
    const host = hostRef.current;
    if (host === null || replay.snapshots.length === 0) return;
    let cancelled = false;
    let destroyed = false;
    let elapsed = 0;
    let previous = 0;
    const app = new Application();
    const destroy = (): void => { if (!destroyed) { try { app.destroy({ removeView: true }, { children: true }); destroyed = true; } catch { setTimeout(destroy, 0); } } };

    async function setup(): Promise<void> {
      try {
        await app.init({ antialias: true, backgroundAlpha: 0, resizeTo: host, resolution: Math.min(window.devicePixelRatio, 2), autoDensity: true });
        if (cancelled) { destroy(); return; }
        host.append(app.canvas);
        app.stage.sortableChildren = true;

        const arena = new Graphics();
        const grid = new Graphics();
        const effects = new Graphics();
        effects.zIndex = 160;
        app.stage.addChild(grid, arena, effects);

        const initial = replay.snapshots[0];
        if (initial === undefined) return;

        const header = new Text({ text: "", style: { fill: THEME.cream, fontFamily: "Arial", fontSize: 20, fontWeight: "900", letterSpacing: 2 } });
        header.anchor.set(0.5); header.zIndex = 300;
        const segment = new Text({ text: BRAND.disclosure, style: { fill: THEME.muted, fontFamily: "Arial", fontSize: 10, fontWeight: "700", letterSpacing: 3 } });
        segment.anchor.set(0.5); segment.zIndex = 300;
        const watermark = new Text({ text: BRAND.handle, style: { fill: THEME.cream, fontFamily: "Arial", fontSize: 22, fontWeight: "900", letterSpacing: 6 } });
        watermark.anchor.set(0.5); watermark.alpha = 0.09; watermark.zIndex = 20;
        app.stage.addChild(header, segment, watermark);

        const views = new Map<string, FighterView>();
        for (const fighter of initial.fighters) {
          const definition = fighterList.find((item) => item.id === fighter.id);
          const color = hexOf(definition?.portrait.color ?? "#e3b55c");
          const root = new Container();
          root.zIndex = 100;
          const telegraph = new Graphics();
          const body = new Graphics().circle(0, 0, 28).fill({ color }).stroke({ color: THEME.cream, width: 3 });
          const initials = new Text({ text: definition?.portrait.initials ?? fighter.id.slice(0, 1).toUpperCase(), style: { fill: THEME.cream, fontFamily: "Arial", fontSize: 18, fontWeight: "900" } });
          initials.anchor.set(0.5);
          const label = new Text({ text: definition?.shortName ?? fighter.id, style: { fill: THEME.cream, fontFamily: "Arial", fontSize: 11, fontWeight: "800", letterSpacing: 1 } });
          label.anchor.set(0.5); label.y = 46;
          const hp = new Text({ text: String(clampDisplayedHp(fighter.hp, fighter.maxHp)), style: { fill: THEME.gold, fontFamily: "Arial", fontSize: 12, fontWeight: "900" } });
          hp.anchor.set(0.5); hp.y = -46;
          root.addChild(telegraph, body, initials, label, hp);
          app.stage.addChild(root);
          views.set(fighter.id, { root, body, telegraph, initials, label, hp });
        }

        const projectileViews = new Map<number, Graphics>();

        app.ticker.add((ticker) => {
          previous = elapsed;
          if (playingRef.current) {
            elapsed += ticker.deltaMS / 1000;
            if (elapsed > replay.durationSeconds) { elapsed = 0; previous = 0; }
          }
          let index = 0;
          while (index < replay.snapshots.length - 1 && (replay.snapshots[index + 1]?.time ?? Infinity) <= elapsed) index += 1;
          const first = replay.snapshots[index] ?? initial;
          const second = replay.snapshots[Math.min(index + 1, replay.snapshots.length - 1)] ?? first;
          const ratio = Math.min(1, Math.max(0, (elapsed - first.time) / Math.max(0.000001, second.time - first.time)));

          const alive = first.fighters.filter((fighter) => fighter.hp > 0);
          const tracked = alive.length > 0 ? alive : first.fighters;
          const cx = tracked.reduce((sum, fighter) => sum + fighter.position.x, 0) / tracked.length;
          const cy = tracked.reduce((sum, fighter) => sum + fighter.position.y, 0) / tracked.length;
          const zoom = first.fighters.some((fighter) => fighter.actionState === "attacking" || fighter.actionState === "windup") ? 1.18 : 1.08;
          const half = WORLD / zoom / 2;
          const cameraX = Math.max(-8 + half, Math.min(8 - half, cx));
          const cameraY = Math.max(-13 + half, Math.min(13 - half, cy));
          const width = app.screen.width;
          const height = app.screen.height;
          const size = Math.max(160, Math.min(width - 34, height - 120));
          const ox = (width - size) / 2;
          const oy = Math.max(86, (height - size) / 2 + 24);
          const unit = size / (WORLD / zoom);
          const point = (x: number, y: number): { x: number; y: number } => ({ x: ox + ((x - cameraX) / (WORLD / zoom) + 0.5) * size, y: oy + ((cameraY - y) / (WORLD / zoom) + 0.5) * size });

          arena.clear()
            .rect(ox - 4, oy - 4, size + 8, size + 8).fill({ color: THEME.gold })
            .rect(ox, oy, size, size).fill({ color: THEME.arena });
          grid.clear();
          for (let line = 1; line < 6; line += 1) {
            const gx = ox + (size * line) / 6;
            const gy = oy + (size * line) / 6;
            grid.moveTo(ox, gy).lineTo(ox + size, gy).stroke({ color: THEME.line, alpha: 0.85, width: 1 });
            grid.moveTo(gx, oy).lineTo(gx, oy + size).stroke({ color: THEME.line, alpha: 0.85, width: 1 });
          }

          const nameA = fighterList.find((item) => item.id === first.fighters[0]?.id)?.shortName ?? "FIGHTER A";
          const nameB = fighterList.find((item) => item.id === first.fighters[1]?.id)?.shortName ?? "FIGHTER B";
          header.text = `${nameA}   VS   ${nameB}`;
          header.x = width / 2; header.y = Math.max(24, oy - 52);
          segment.x = width / 2; segment.y = Math.max(44, oy - 28);
          watermark.x = width / 2; watermark.y = oy + size * 0.86;

          for (let i = 0; i < first.fighters.length; i += 1) {
            const a = first.fighters[i];
            if (a === undefined) continue;
            const fighter = interp(a, second.fighters[i], ratio);
            const view = views.get(fighter.id);
            if (view === undefined) continue;
            const definition = fighterList.find((item) => item.id === fighter.id);
            const p = point(fighter.position.x, fighter.position.y);
            view.root.x = p.x; view.root.y = p.y;
            const attacking = fighter.actionState === "attacking";
            view.root.scale.set(attacking ? 1.12 : fighter.actionState === "hurt" ? 0.9 : 1);
            view.body.tint = attacking ? THEME.gold : fighter.actionState === "hurt" ? THEME.red : 0xffffff;
            view.hp.text = String(clampDisplayedHp(fighter.hp, fighter.maxHp));
            view.label.alpha = fighter.hp > 0 ? 1 : 0.3;
            view.telegraph.clear();
            if (fighter.actionState === "windup") {
              const progress = windupProgress(fighter.windupRemaining, definition?.attack.windupSeconds ?? 0.5);
              view.telegraph.circle(0, 0, 34 + (1 - progress) * 26).stroke({ color: hexOf(definition?.portrait.accent ?? "#e3b55c"), width: 3, alpha: 0.35 + progress * 0.5 });
            }
          }

          const live = new Set<number>();
          for (const projectile of first.projectiles) {
            live.add(projectile.id);
            const next = second.projectiles.find((entry) => entry.id === projectile.id) ?? projectile;
            const p = point(mix(projectile.position.x, next.position.x, ratio), mix(projectile.position.y, next.position.y, ratio));
            let view = projectileViews.get(projectile.id);
            if (view === undefined) {
              view = new Graphics();
              view.zIndex = 50;
              projectileViews.set(projectile.id, view);
              app.stage.addChild(view);
            }
            view.visible = true;
            view.x = p.x; view.y = p.y;
            const radius = Math.max(4, projectile.radius * unit);
            view.clear().circle(0, 0, radius).fill({ color: projectileColor(projectile), alpha: projectile.armed ? 1 : 0.45 }).stroke({ color: THEME.cream, width: projectile.armed ? 2 : 1 });
          }
          for (const [id, view] of projectileViews) if (!live.has(id)) view.visible = false;

          // Radial pulses and charges are event-driven, so they are drawn from the event list by time.
          effects.clear();
          for (const event of replay.events) {
            if (event.type === "shockwave") {
              const age = elapsed - event.time;
              if (age < 0 || age > event.durationSeconds * 1.6) continue;
              const progress = Math.min(1, age / Math.max(0.001, event.durationSeconds));
              const p = point(event.position.x, event.position.y);
              effects.circle(p.x, p.y, event.radius * unit * (0.3 + progress * 0.7)).stroke({ color: hexOf(fighterList.find((item) => item.id === event.fighterId)?.portrait.color ?? "#e3b55c"), width: Math.max(2, 8 * (1 - progress)), alpha: 1 - progress });
            } else if (event.type === "charge") {
              const age = elapsed - event.time;
              if (age < 0 || age > event.durationSeconds) continue;
              const p = point(event.from.x, event.from.y);
              const reach = unit * 2.4 * (age / Math.max(0.001, event.durationSeconds));
              effects.moveTo(p.x, p.y).lineTo(p.x + event.aim.x * reach, p.y - event.aim.y * reach).stroke({ color: THEME.red, width: 10, alpha: 0.65 });
            }
          }
          if (previous > elapsed) effects.clear();
        });
      } catch (error: unknown) {
        if (!cancelled) setSetupError(error instanceof Error ? error.message : String(error));
      }
    }

    void setup();
    return () => { cancelled = true; destroy(); };
  }, [replay, restartToken]);

  if (setupError !== null) return <div className="replay-error" role="alert"><strong>Replay renderer gagal dimuat</strong><span>{setupError}</span></div>;
  return <div className="pixi-host" ref={hostRef} aria-label="Arena replay Republic Rumble" />;
}
