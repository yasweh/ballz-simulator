# Republic Rumble Studio

Local-first 2D political parody battle simulator. The headless engine—not an LLM—decides every result. Production runs use injected cryptographic randomness and a UUID `runId`; saved replays contain complete snapshots, so preview and video rendering never rerun a selected battle.

All portraits and effects are placeholders. The product is unofficial fictional parody. Abilities are invented for comedy; no voice cloning, generated speech, automatic politician-photo downloads, realistic gore, or factual allegations are used.

## Requirements

- Node.js 22+
- pnpm 10+
- FFmpeg (Remotion uses it for H.264/AAC output)

## Commands

```powershell
pnpm install
pnpm sim:single --fighter-a prabowo --fighter-b luhut
pnpm sim:batch --fighter-a prabowo --fighter-b luhut --runs 10000 --output replays
pnpm studio
pnpm reference:import --file .\reference.mp4 --title "Collision study"
pnpm assets:generate-sfx
pnpm balance:report
pnpm video:render --input replays/replay-1-<runId>.json --output renders/final.mp4
```

Studio development uses Vite at `http://127.0.0.1:5173` and the local simulation API at `http://127.0.0.1:8787`. `pnpm studio:start` serves a production build on port 8788.

## Combat model

Every fighter owns **exactly one attack**. There are no skill loadouts, cooldown roulettes, ultimates, summons, or battle cries. A fighter's identity is the combination of three things:

- **`shape`** — how one attack cycle is laid out in space: `spread`, `ring`, `stream`, `lance`, `shockwave`, `charge`, `orbit`, `mine-line`.
- **`behavior`** — how each spawned object then moves: `straight`, `homing`, `boomerang`, `orbit`, `mine`.
- **cadence** — a fixed `intervalSeconds` with a visible `windupSeconds` telegraph before every release.

The cycle is always wind-up → release → spawn, on a strict timer with a small seeded jitter so two fighters never lock into permanent unison. Nothing is ever fired at random, and no fighter can choose a different attack mid-match.

## Movement model

Fighters are **not** rigid bodies. Each one is a heading plus a cruise speed that the engine integrates directly:

- The desired heading comes from `computeSteeringDirection`, which holds `preferredRange` from the opponent, circles it (flipping direction on a seeded interval), and bends away from walls before touching them.
- The actual heading rotates towards the desired heading at a capped rate (`stats.turnRate`), which is what makes turns read as arcs instead of snaps.
- Knockback is a separate velocity term that decays exponentially, so hits push fighters convincingly without destroying their steering.
- Containment is a **hard clamp** applied every tick: a position outside the arena is impossible, not merely unlikely. The heading and knockback are mirrored on the wall normal to produce a clean bounce, and the engine throws if a fighter is ever found out of bounds.

Rapier still simulates projectiles, which is where physical wall ricochets are worth having. Projectile-versus-fighter hits are resolved by explicit distance checks, so orbiting discs and armed mines are exactly as reliable as a fast lance.

## Architecture

```text
apps/
  renderer/       Remotion 1080x1920 snapshot renderer, broadcast theme and audio mixer
  studio/         React/Vite controls, local API, PixiJS replay preview
assets/sfx/       Generated original PCM WAV placeholders and manifest
docs/             Character sheet and full matchup balance smoke report
packages/
  content/        Zod schemas and the data-driven 15-fighter roster
  reference-schema/ Shared Zod contracts for footage, tracking, findings, and proposals
  reference-lab/  Local FFmpeg pipeline, motion analysis, Knowledge Bible feedback loop
  sim/            Headless fixed-step engine, worker batch, ranking
references/       Immutable originals and generated local analysis artifacts
scripts/          Rapier compatibility patch, SFX and balance generators
```

The simulation package has no React, PixiJS, Remotion, DOM, Canvas, or browser imports. Rendering resolves `placeholderRendererId` and fighter `stateAssets` independently from combat; later idle/moving/windup/attacking/hurt PNGs can replace procedural art without touching engine mechanics.

Batch workers run independent crypto-random battles, reject replays whose overlap metric exceeds 0.25 seconds, and rank candidates primarily by the smallest final HP difference. Drama score, duration, and stable run ID order are deterministic tie-breakers. Fingerprints keep the selected top five meaningfully distinct.

## Verification

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Tests cover injected fixed-sequence reproducibility, divergent sequences, finite state, termination, arena containment across many matchups, anti-overlap, telegraphed attack cadence, turn-rate smoothness, movement speed floors, dead-fighter actions, every projectile behavior (mine arming, orbit radius, homing curvature, boomerang return), shockwave and charge damage, roster attack distinctness, shape-specific parameter completeness, steering and rotation helpers, WAV validity/peak level, numeric HP clamping, React StrictMode/Pixi lifecycle, frontend batch submission, and the absence of direct `Math.random()` calls.

Reference Lab is available at `/references`. It imports user-owned footage locally, creates proxy/clip/slow-motion/frame/contact-sheet derivatives, and updates `references/analysis/knowledge-bible.json` with measured findings. Optional Gemini semantic analysis is enabled only when `.env` contains `GEMINI_API_KEY` and the user explicitly consents to that video's remote upload. Gemini findings remain `needs-review`, cannot determine winners, and never auto-apply engine changes. Engine parameter proposals require explicit approval; apply creates a backup, runs simulation tests, and automatically restores the previous config if validation fails. See [docs/reference-lab.md](docs/reference-lab.md).

## Known limitations

- Balance is tuned by measured win rate and time-to-kill across the full matchup grid, not by hand-authored counters. Rock-paper-scissors edges between individual pairs are expected and not corrected.
- Full snapshots are retained for each in-flight battle before worker pruning. This is robust but memory/compute heavy at 10,000 runs.
- Generated SFX are deliberately synthetic placeholders; the renderer mixes recorded variations but has no advanced mastering/ducking pass yet.
- The generated balance report uses three runs per matchup and is a smoke test, not statistically reliable balance evidence.

See [docs/CHARACTERS.md](docs/CHARACTERS.md) for the roster sheet and [docs/BALANCE_REPORT.md](docs/BALANCE_REPORT.md) for all 105 implemented matchups.
