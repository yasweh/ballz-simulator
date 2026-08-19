# Reference Lab

Reference Lab is an integrated, local-first feedback loop inside Republic Rumble Studio. It accepts user-provided MP4, MOV, or WebM footage and keeps the original immutable under `references/raw/`. All proxies, clips, slow-motion files, extracted frames, contact sheets, tracking output, comparisons, and backups are generated as separate artifacts.

## Optional Gemini video analysis

The default pipeline remains local OpenCV motion analysis. To add semantic video understanding:

1. Create a Gemini API key in Google AI Studio.
2. Copy `.env.example` to `.env` at the workspace root.
3. Set `GEMINI_API_KEY` and restart `pnpm studio`.
4. In Reference Lab, enable **Google Gemini**, then explicitly approve the remote upload for that video.

The API key is read only by the local Node backend and is never sent to the browser. The Studio uploads the prepared MP4 through Gemini Files API, waits for processing, requests structured observations, writes them to the Knowledge Bible as `needs-review`, and deletes the remote Files API object after the request. Gemini observations can propose feedback but cannot select a winner or mutate battle parameters automatically.

## Workflow

1. Open `/references`, choose a video, and confirm that you have the right to use it.
2. Upload it. Proxy generation and local OpenCV motion analysis begin automatically in the background.
3. The analyzer selects two dominant moving regions, identifies candidate contact/wall/projectile-like events, classifies the analysis focus, and calculates normalized separation, velocity, contact duration, knockback, pacing, and wall-bounce metrics.
4. Findings are written automatically to `references/analysis/knowledge-bible.json` with evidence, confidence, and `needs-review` status.
5. Inspect the detected boxes and event timeline. Manual Fighter A/B boxes are optional corrections when motion-first tracking picks the wrong regions.
6. Compare the reference with an existing simulator render and create parameter proposals from the gap report.
7. Approve a proposal explicitly before applying it. Apply writes `config/balance-overrides.json` and stores the previous file in `references/analysis/backups/`. Revert restores that backup.

Knowledge Bible updates are automatic after local analysis. Simulator balance changes are deliberately not automatic: the reviewer must approve and apply each proposal. The simulation workers load approved overrides while retaining deterministic seeded behavior.

## CLI

```text
pnpm reference:import --file ./my-video.mp4 --title "Collision study"
pnpm reference:prepare --id <reference-id>
pnpm reference:clip --id <reference-id> --name Impact --category fighter-collision --start 500 --end 1600
pnpm reference:frames --id <clip-id>
pnpm reference:analyze --id <reference-id>
pnpm reference:compare --id <reference-id> --render sample.mp4
```

FFmpeg, FFprobe, Python, and OpenCV (`cv2`) must be available locally. No video is uploaded to an external provider in this implementation. Motion-first labels such as fighter or projectile are explicitly marked inferred; semantic object recognition would require an optional vision model and separate upload consent.
