import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { GeminiVideoAnalysisSchema, GeminiVideoResponseSchema, type GeminiVideoAnalysis, type KnowledgeFinding } from "@republic-rumble/reference-schema";
import { z } from "zod";
import type { ReferenceStore } from "./store.js";

const wait = async (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));

export interface GeminiAnalysisOptions {
  explicitUploadConsent: boolean;
  apiKey?: string;
  model?: string;
}

export async function analyzeReferenceWithGemini(store: ReferenceStore, referenceId: string, options: GeminiAnalysisOptions): Promise<GeminiVideoAnalysis> {
  if (!options.explicitUploadConsent) throw new Error("Persetujuan upload ke Google Gemini wajib diberikan untuk setiap analisis");
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("Gemini belum dikonfigurasi. Isi GEMINI_API_KEY di file .env lalu restart Studio");
  const detail = await store.getReference(referenceId); const relativeVideo = detail.reference.proxyPath ?? detail.reference.originalPath; const video = path.resolve(store.paths.workspace, relativeVideo); const model = options.model ?? process.env.GEMINI_MODEL ?? "gemini-3.6-flash"; const ai = new GoogleGenAI({ apiKey });
  const uploaded = await ai.files.upload({ file: video, config: { mimeType: "video/mp4", displayName: `republic-rumble-${referenceId}` } });
  if (!uploaded.name) throw new Error("Gemini Files API tidak mengembalikan nama file");
  try {
    let current = uploaded; let polls = 0;
    while (current.state === "PROCESSING" && polls < 120) { await wait(5000); current = await ai.files.get({ name: uploaded.name }); polls += 1; }
    if (current.state === "FAILED") throw new Error(`Gemini gagal memproses video: ${current.error?.message ?? "unknown error"}`);
    if (current.state !== "ACTIVE" || !current.uri || !current.mimeType) throw new Error("Gemini video belum ACTIVE setelah 10 menit");
    const prompt = [
      "Analyze this user-provided battle-game reference strictly as fictional game footage.",
      "Identify movement style, wall bounces, contact/knockback, projectile cadence, attack telegraphs, visual state changes, sound timing, pacing, and camera motion.",
      "Use timestamps in MM:SS internally and return timestampMs numerically. Describe only observable audiovisual evidence; do not identify real people, make factual allegations, or infer crimes.",
      "Suggestions may reference deterministic simulator parameters, but never choose a winner and never propose randomness outside a seeded simulation context.",
      "Return concise structured JSON matching the supplied schema.",
    ].join(" ");
    const interaction = await ai.interactions.create({
      model, store: false,
      input: [{ type: "video", uri: current.uri, mime_type: "video/mp4" }, { type: "text", text: prompt }],
      response_format: { type: "text", mime_type: "application/json", schema: z.toJSONSchema(GeminiVideoResponseSchema) as Record<string, unknown> },
    });
    if (!interaction.output_text) throw new Error("Gemini tidak mengembalikan output teks");
    const response = GeminiVideoResponseSchema.parse(JSON.parse(interaction.output_text) as unknown); const now = new Date().toISOString();
    const analysis = GeminiVideoAnalysisSchema.parse({ id: randomUUID(), referenceId, provider: "google-gemini-video", model, ...response, createdAt: now });
    await mkdir(store.paths.analysis, { recursive: true }); await writeFile(path.join(store.paths.analysis, `gemini-${referenceId}.json`), `${JSON.stringify(analysis, null, 2)}\n`, "utf8");
    const findings: KnowledgeFinding[] = analysis.observations.map((observation) => ({ id: randomUUID(), referenceId, category: `gemini-${observation.category}`, evidence: `Google Gemini video analysis (${model}): ${observation.evidence}`, timestampMs: observation.timestampMs, measurement: { value: observation.confidence, unit: "confidence-score" }, inference: observation.observation, confidence: observation.confidence, ...(observation.suggestedParameterPath === undefined ? {} : { parameterPath: observation.suggestedParameterPath }), reviewStatus: "needs-review", createdAt: now }));
    const bible = await store.bible(); bible.version += 1; bible.updatedAt = now; bible.findings = bible.findings.filter((finding) => finding.referenceId !== referenceId || !finding.evidence.startsWith("Google Gemini video analysis")); bible.findings.push(...findings); bible.iterations.push({ id: randomUUID(), referenceId, label: `Gemini semantic analysis v${bible.version}`, measurements: { semanticObservations: findings.length }, createdAt: now }); await store.writeBible(bible);
    return analysis;
  } finally {
    await ai.files.delete({ name: uploaded.name }).catch(() => undefined);
  }
}
