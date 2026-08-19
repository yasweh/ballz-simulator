import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  KnowledgeBibleSchema,
  AutomaticAnalysisSchema,
  ParameterProposalSchema,
  ReferenceAnnotationSchema,
  ReferenceClipSchema,
  ReferenceVideoSchema,
  VideoComparisonSchema,
  type KnowledgeBible,
  type AutomaticAnalysis,
  type ParameterProposal,
  type ReferenceAnnotation,
  type ReferenceClip,
  type ReferenceVideo,
  type TrackedEntity,
  type VideoComparison,
} from "@republic-rumble/reference-schema";
import { z } from "zod";
import { createReferencePaths, type ReferencePaths } from "./paths.js";

const TrackingRecordSchema = z.object({ referenceId: z.string().uuid(), entities: z.array(z.unknown()), updatedAt: z.string().datetime() });
const StoreSchema = z.object({
  version: z.literal(1),
  references: z.array(ReferenceVideoSchema),
  clips: z.array(ReferenceClipSchema),
  annotations: z.array(ReferenceAnnotationSchema),
  tracking: z.array(TrackingRecordSchema),
  comparisons: z.array(VideoComparisonSchema),
  proposals: z.array(ParameterProposalSchema),
  analyses: z.array(AutomaticAnalysisSchema).default([]),
});
type StoreData = z.infer<typeof StoreSchema>;

const emptyStore = (): StoreData => ({ version: 1, references: [], clips: [], annotations: [], tracking: [], comparisons: [], proposals: [], analyses: [] });
const emptyBible = (): KnowledgeBible => ({ version: 1, updatedAt: new Date().toISOString(), findings: [], iterations: [] });

async function atomicJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

export class ReferenceStore {
  readonly paths: ReferencePaths;
  constructor(workspace?: string) { this.paths = createReferencePaths(workspace); }

  async initialize(): Promise<void> {
    await Promise.all(Object.values(this.paths).filter((item) => typeof item === "string" && !path.extname(item)).map((directory) => mkdir(directory, { recursive: true })));
    await mkdir(path.dirname(this.paths.balanceOverrides), { recursive: true });
    try { await readFile(this.paths.store, "utf8"); } catch { await atomicJson(this.paths.store, emptyStore()); }
    try { await readFile(this.paths.knowledgeBible, "utf8"); } catch { await atomicJson(this.paths.knowledgeBible, emptyBible()); }
  }

  async read(): Promise<StoreData> { await this.initialize(); return StoreSchema.parse(JSON.parse(await readFile(this.paths.store, "utf8"))); }
  async write(data: StoreData): Promise<void> { await atomicJson(this.paths.store, StoreSchema.parse(data)); }
  async bible(): Promise<KnowledgeBible> { await this.initialize(); return KnowledgeBibleSchema.parse(JSON.parse(await readFile(this.paths.knowledgeBible, "utf8"))); }
  async writeBible(bible: KnowledgeBible): Promise<void> { await atomicJson(this.paths.knowledgeBible, KnowledgeBibleSchema.parse(bible)); }

  async listReferences(): Promise<ReferenceVideo[]> { return (await this.read()).references.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  async getReference(id: string): Promise<{ reference: ReferenceVideo; clips: ReferenceClip[]; annotations: ReferenceAnnotation[]; tracking: TrackedEntity[]; analyses: AutomaticAnalysis[]; comparisons: VideoComparison[]; proposals: ParameterProposal[] }> {
    const data = await this.read(); const reference = data.references.find((item) => item.id === id); if (!reference) throw new Error("Reference video tidak ditemukan");
    return { reference, clips: data.clips.filter((item) => item.referenceId === id), annotations: data.annotations.filter((item) => item.referenceId === id), tracking: (data.tracking.find((item) => item.referenceId === id)?.entities ?? []) as TrackedEntity[], analyses: data.analyses.filter((item) => item.referenceId === id), comparisons: data.comparisons.filter((item) => item.referenceId === id), proposals: data.proposals.filter((item) => item.sourceReferenceId === id) };
  }
  async mutate(mutator: (data: StoreData) => void): Promise<StoreData> { const data = await this.read(); mutator(data); await this.write(data); return data; }
}
