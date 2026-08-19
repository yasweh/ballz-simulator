import { constants } from "node:fs";
import { copyFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { ClipCategory, ReferenceClip, ReferenceVideo } from "@republic-rumble/reference-schema";
import type { ReferencePaths } from "./paths.js";

export interface VideoProbe { durationMs: number; width: number; height: number; fps: number; hasAudio: boolean; }

export function runMediaTool(command: string, args: string[], cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, windowsHide: true, shell: false }); let stdout = ""; let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => { stdout += chunk.toString(); }); child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on("error", reject); child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(`${command} gagal: ${stderr.slice(-1200)}`)));
  });
}
const ratio = (value: string | undefined): number => { if (!value) return 30; const [a, b] = value.split("/").map(Number); return b ? (a ?? 30) / b : (a ?? 30); };
export async function probeVideo(file: string): Promise<VideoProbe> {
  const raw = await runMediaTool("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]);
  const parsed = JSON.parse(raw) as { streams?: Array<{ codec_type?: string; width?: number; height?: number; avg_frame_rate?: string }>; format?: { duration?: string } };
  const video = parsed.streams?.find((stream) => stream.codec_type === "video"); if (!video?.width || !video.height) throw new Error("File tidak memiliki stream video yang valid");
  const durationMs = Math.round(Number(parsed.format?.duration ?? 0) * 1000); if (!(durationMs > 0)) throw new Error("Durasi video tidak valid");
  return { durationMs, width: video.width, height: video.height, fps: ratio(video.avg_frame_rate), hasAudio: parsed.streams?.some((stream) => stream.codec_type === "audio") ?? false };
}

export async function importReferenceVideo(input: { sourcePath: string; title: string; confirmedRights: boolean; tags?: string[] }, paths: ReferencePaths): Promise<ReferenceVideo> {
  if (!input.confirmedRights) throw new Error("Konfirmasi hak penggunaan dan privasi wajib dicentang");
  const extension = path.extname(input.sourcePath).toLowerCase(); if (![".mp4", ".mov", ".webm"].includes(extension)) throw new Error("Format tidak didukung. Gunakan MP4, MOV, atau WebM");
  const metadata = await probeVideo(input.sourcePath); const id = randomUUID(); await mkdir(paths.raw, { recursive: true });
  const destination = path.join(paths.raw, `${id}${extension}`); await copyFile(input.sourcePath, destination, constants.COPYFILE_EXCL); const file = await stat(destination); const now = new Date().toISOString();
  return { id, title: input.title.trim(), originalPath: path.relative(paths.workspace, destination), durationMs: metadata.durationMs, width: metadata.width, height: metadata.height, fps: metadata.fps, hasAudio: metadata.hasAudio, fileSize: file.size, tags: input.tags ?? [], notes: "", status: "imported", clipCount: 0, annotationCount: 0, linkedRenderIds: [], createdAt: now, updatedAt: now };
}

export async function prepareReference(reference: ReferenceVideo, paths: ReferencePaths): Promise<ReferenceVideo> {
  const source = path.resolve(paths.workspace, reference.originalPath); await Promise.all([mkdir(paths.proxy, { recursive: true }), mkdir(paths.contactSheets, { recursive: true })]);
  const proxy = path.join(paths.proxy, `${reference.id}.mp4`); const thumbnail = path.join(paths.contactSheets, `${reference.id}-thumbnail.jpg`);
  await runMediaTool("ffmpeg", ["-y", "-i", source, "-vf", "scale='min(960,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-c:a", "aac", "-movflags", "+faststart", proxy]);
  await runMediaTool("ffmpeg", ["-y", "-ss", String(Math.max(0, reference.durationMs / 2000)), "-i", source, "-frames:v", "1", "-vf", "scale=480:-2", thumbnail]);
  return { ...reference, proxyPath: path.relative(paths.workspace, proxy), thumbnailPath: path.relative(paths.workspace, thumbnail), status: "ready", updatedAt: new Date().toISOString() };
}

export async function createClip(input: { reference: ReferenceVideo; name: string; category: ClipCategory; startMs: number; endMs: number }, paths: ReferencePaths): Promise<ReferenceClip> {
  if (!(input.startMs >= 0 && input.endMs > input.startMs && input.endMs <= input.reference.durationMs)) throw new Error("Rentang clip berada di luar durasi video");
  await mkdir(paths.clips, { recursive: true }); const id = randomUUID(); const output = path.join(paths.clips, `${id}.mp4`); const source = path.resolve(paths.workspace, input.reference.originalPath);
  await runMediaTool("ffmpeg", ["-y", "-ss", (input.startMs / 1000).toFixed(3), "-i", source, "-t", ((input.endMs - input.startMs) / 1000).toFixed(3), "-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", output]);
  return { id, referenceId: input.reference.id, name: input.name, category: input.category, startMs: input.startMs, endMs: input.endMs, outputPath: path.relative(paths.workspace, output), createdAt: new Date().toISOString() };
}
export async function createSlowMotion(clip: ReferenceClip, paths: ReferencePaths): Promise<string> { await mkdir(paths.slowMotion, { recursive: true }); const output = path.join(paths.slowMotion, `${clip.id}-4x.mp4`); const source = path.resolve(paths.workspace, clip.outputPath); const probe = await probeVideo(source); const args = ["-y", "-i", source, "-filter:v", "setpts=4.0*PTS"]; if (probe.hasAudio) args.push("-filter:a", "atempo=0.5,atempo=0.5"); args.push("-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", output); await runMediaTool("ffmpeg", args); return path.relative(paths.workspace, output); }
export async function extractFrames(clip: ReferenceClip, paths: ReferencePaths, fps = 12): Promise<string> { const directory = path.join(paths.frames, clip.id); await mkdir(directory, { recursive: true }); await runMediaTool("ffmpeg", ["-y", "-i", path.resolve(paths.workspace, clip.outputPath), "-vf", `fps=${fps}`, path.join(directory, "frame-%06d.jpg")]); return path.relative(paths.workspace, directory); }
export async function createContactSheet(clip: ReferenceClip, paths: ReferencePaths): Promise<string> { await mkdir(paths.contactSheets, { recursive: true }); const output = path.join(paths.contactSheets, `${clip.id}.jpg`); const duration = Math.max(0.1, (clip.endMs - clip.startMs) / 1000); await runMediaTool("ffmpeg", ["-y", "-i", path.resolve(paths.workspace, clip.outputPath), "-vf", `fps=${12 / duration},scale=320:-1,tile=4x3:padding=4:margin=4`, "-frames:v", "1", output]); return path.relative(paths.workspace, output); }
