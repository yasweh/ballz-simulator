import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fighterList } from "../packages/content/src/index.js";

const OUTPUT = path.resolve("docs/CHARACTERS.md");

function assetRows(id: string): string {
  return ["idle", "moving", "windup", "attacking", "hurt"].map((state) => `\`assets/fighters/${id}/${state}.png\``).join(" · ");
}

async function main(): Promise<void> {
  const summary = fighterList.map((fighter) => {
    const a = fighter.attack;
    return `| ${fighter.shortName} | ${fighter.roleLabel} | ${a.name} | \`${a.shape}\` + \`${a.behavior}\` | ${a.count}× | ${a.intervalSeconds.toFixed(1)}s | ${a.windupSeconds.toFixed(2)}s | ${a.damage} | ${fighter.stats.maxHp} |`;
  }).join("\n");

  const sheets = fighterList.map((fighter) => {
    const a = fighter.attack;
    const extras = [
      a.spreadRadians === undefined ? undefined : `spread ${a.spreadRadians.toFixed(2)} rad`,
      a.burstIntervalSeconds === undefined ? undefined : `burst interval ${a.burstIntervalSeconds.toFixed(2)}s`,
      a.speed === undefined ? undefined : `speed ${a.speed} px/s`,
      a.bounces > 0 ? `${a.bounces} wall bounce${a.bounces === 1 ? "" : "es"}` : undefined,
      a.perTargetHitCap > 1 ? `hits target up to ${a.perTargetHitCap}×` : undefined,
      a.homingTurnRate === undefined ? undefined : `homing ${a.homingTurnRate} rad/s`,
      a.returnAfterSeconds === undefined ? undefined : `returns after ${a.returnAfterSeconds.toFixed(2)}s`,
      a.orbitRadius === undefined ? undefined : `orbit ${a.orbitRadius} px @ ${String(a.orbitAngularSpeed ?? 0)} rad/s`,
      a.armDelaySeconds === undefined ? undefined : `arms after ${a.armDelaySeconds.toFixed(2)}s`,
      a.blastRadius === undefined ? undefined : `blast ${a.blastRadius} px`,
      a.chargeSpeed === undefined ? undefined : `charge ${a.chargeSpeed} px/s for ${String(a.chargeSeconds ?? 0)}s`,
    ].filter((value): value is string => value !== undefined);

    return [
      `### ${fighter.shortName} — ${fighter.displayName}`,
      "",
      `*${fighter.tagline}*`,
      "",
      `- **Role**: ${fighter.roleLabel} (\`${fighter.role}\`)`,
      `- **Stats**: ${fighter.stats.maxHp} HP · ${fighter.stats.moveSpeed} px/s cruise · ${fighter.stats.turnRate} rad/s turn · radius ${fighter.stats.radius} px · preferred range ${fighter.preferredRange} px`,
      `- **Attack**: ${a.name} — \`${a.shape}\` shape with \`${a.behavior}\` behavior, ${a.count}× per cycle`,
      `- **Cadence**: ${a.windupSeconds.toFixed(2)}s telegraph, then release, every ${a.intervalSeconds.toFixed(1)}s`,
      `- **Damage**: ${a.damage} per hit · knockback ${a.knockback}`,
      extras.length === 0 ? undefined : `- **Parameters**: ${extras.join(" · ")}`,
      `- **Renderer**: \`${a.visual.placeholderRendererId}\` · sound family \`${a.visual.soundFamilyId}\` · signature \`${a.visual.signatureSoundId}\``,
      `- **Art slots**: ${assetRows(fighter.id)}`,
      fighter.safetyNote === undefined ? undefined : `- **Note**: ${fighter.safetyNote}`,
    ].filter((line): line is string => line !== undefined).join("\n");
  }).join("\n\n");

  const document = `# Republic Rumble — Character Sheet

Generated from \`packages/content/src/fighters.ts\` by \`pnpm docs:characters\`. Do not edit by hand.

Every fighter owns exactly one attack. Identity comes from the \`shape\` + \`behavior\` pair and the fixed cadence, never from a skill list. All portraits and effects below are placeholders; the listed art slots are optional and can be dropped in without touching engine mechanics.

## Roster at a glance

| Fighter | Role | Attack | Pattern | Count | Interval | Telegraph | Damage | HP |
|---|---|---|---|---:|---:|---:|---:|---:|
${summary}

## Sheets

${sheets}
`;

  await mkdir(path.dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, document, "utf8");
  process.stdout.write(`Wrote ${OUTPUT} for ${String(fighterList.length)} fighters.\n`);
}

void main();
