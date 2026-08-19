import { Composition } from "remotion";
import { z } from "zod";
// Type-only: importing a value from the sim package would drag node:crypto into the Remotion bundle.
import type { BattleReplay } from "@republic-rumble/sim";
import { RumbleVideo, type VideoProps } from "./video";

const emptyReplay: BattleReplay = {
  runId: "preview", engineVersion: "1.0.0", configurationHashes: { arena: "", fighterA: "", fighterB: "" }, winner: "prabowo", remainingHp: { prabowo: 1, luhut: 0 }, durationSeconds: 1, events: [], visualEvents: [], soundEvents: [],
  metrics: { durationSeconds: 1, ticks: 60, totalDamage: 0, attacksLaunched: 0, projectileHits: 0, shockwaveHits: 0, chargeHits: 0, projectileRicochets: 0, wallBounces: 0, fighterCollisions: 0, averageFighterSeparation: 0, longestContinuousOverlapSeconds: 0, leadChanges: 0, nearDeathMoments: 0, idleSeconds: 0 },
  snapshots: [], replayFingerprint: "", resultHash: "",
};
const videoSchema = z.object({ replay: z.any(), sfxManifest: z.any() });

export function RemotionRoot(): React.JSX.Element {
  return <Composition<typeof videoSchema, VideoProps> id="RumbleReplay" schema={videoSchema} component={RumbleVideo} width={1080} height={1920} fps={30} durationInFrames={30} defaultProps={{ replay: emptyReplay, sfxManifest: { families: {}, signatures: {} } }} calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, Math.ceil(props.replay.durationSeconds * 30)) })} />;
}
