import { z } from "zod";

export const ReferenceStatusSchema = z.enum(["imported", "preprocessing", "ready", "analyzing", "analyzed", "needs-review", "approved", "failed", "archived"]);
export const ClipCategorySchema = z.enum(["fighter-movement", "fighter-collision", "wall-collision", "projectile", "projectile-ricochet", "melee", "ultimate", "summon", "health-bar", "visual-effect", "sound-design", "full-battle", "other"]);
export const AnnotationTypeSchema = z.enum(["fighter-a", "fighter-b", "projectile", "summon", "obstacle", "pickup", "wall", "health-bar", "visual-effect", "camera-region", "unknown"]);
export const GeometrySchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().min(0).max(1), height: z.number().min(0).max(1), polygon: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) })).optional(), center: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional() });
export const ReferenceVideoSchema = z.object({ id: z.string().uuid(), title: z.string().min(1), description: z.string().optional(), originalPath: z.string().min(1), proxyPath: z.string().optional(), thumbnailPath: z.string().optional(), durationMs: z.number().positive(), width: z.number().int().positive(), height: z.number().int().positive(), fps: z.number().positive(), hasAudio: z.boolean(), fileSize: z.number().int().positive(), tags: z.array(z.string()), notes: z.string().default(""), status: ReferenceStatusSchema, clipCount: z.number().int().nonnegative().default(0), annotationCount: z.number().int().nonnegative().default(0), linkedRenderIds: z.array(z.string()).default([]), createdAt: z.string().datetime(), updatedAt: z.string().datetime() });
export const ReferenceClipSchema = z.object({ id: z.string().uuid(), referenceId: z.string().uuid(), name: z.string().min(1), category: ClipCategorySchema, startMs: z.number().nonnegative(), endMs: z.number().positive(), outputPath: z.string().min(1), slowMotionPath: z.string().optional(), framesPath: z.string().optional(), contactSheetPath: z.string().optional(), notes: z.string().optional(), createdAt: z.string().datetime() }).refine((clip) => clip.startMs < clip.endMs, "Clip start must be lower than clip end");
export const ReferenceAnnotationSchema = z.object({ id: z.string().uuid(), referenceId: z.string().uuid(), clipId: z.string().uuid().optional(), frame: z.number().int().nonnegative(), timestampMs: z.number().nonnegative(), type: AnnotationTypeSchema, geometry: GeometrySchema, label: z.string().optional(), notes: z.string().optional(), createdAt: z.string().datetime() });
export const TrackedFrameSchema = z.object({ frame: z.number().int().nonnegative(), timestampMs: z.number().nonnegative(), x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().min(0).max(1), height: z.number().min(0).max(1), centerX: z.number().min(0).max(1), centerY: z.number().min(0).max(1), confidence: z.number().min(0).max(1) });
export const TrackedEntitySchema = z.object({ entityType: AnnotationTypeSchema, label: z.string(), frames: z.array(TrackedFrameSchema) });
export const MotionMetricsSchema = z.object({ units: z.object({ distance: z.literal("arena-widths"), velocity: z.literal("arena-widths-per-second"), duration: z.literal("milliseconds") }), averageFighterSeparation: z.number().nonnegative(), minimumFighterSeparation: z.number().nonnegative(), maximumFighterSpeed: z.number().nonnegative(), averageFighterSpeed: z.number().nonnegative(), contactDurationMs: z.number().nonnegative(), knockbackDistance: z.number().nonnegative(), wallBounceDistance: z.number().nonnegative(), sampleCount: z.number().int().nonnegative() });
export const GapItemSchema = z.object({ category: z.enum(["contact-duration", "knockback-distance", "wall-bounce-distance", "average-fighter-separation"]), priority: z.enum(["critical", "high", "medium", "low"]), referenceValue: z.number(), simulatorValue: z.number(), difference: z.number(), unit: z.string(), evidence: z.string(), parameterPath: z.string(), currentValue: z.unknown(), suggestedValue: z.unknown(), confidence: z.number().min(0).max(1), sideEffects: z.array(z.string()) });
export const VideoComparisonSchema = z.object({ id: z.string().uuid(), referenceId: z.string().uuid(), renderId: z.string(), alignmentMs: z.number(), metrics: MotionMetricsSchema, gapReport: z.array(GapItemSchema), createdAt: z.string().datetime() });
export const ParameterProposalSchema = z.object({ id: z.string().uuid(), sourceReferenceId: z.string().uuid(), sourceTimestamp: z.number().nonnegative(), parameterPath: z.string(), currentValue: z.unknown(), proposedValue: z.unknown(), evidence: z.string().min(1), confidence: z.number().min(0).max(1), sideEffects: z.array(z.string()), status: z.enum(["proposed", "approved", "rejected", "applied", "reverted"]), oldValue: z.unknown().optional(), backupPath: z.string().optional(), createdAt: z.string().datetime(), updatedAt: z.string().datetime() });
export const KnowledgeFindingSchema = z.object({ id: z.string().uuid(), referenceId: z.string().uuid(), category: z.string(), evidence: z.string(), timestampMs: z.number().nonnegative(), measurement: z.object({ value: z.number(), unit: z.string() }), inference: z.string(), confidence: z.number().min(0).max(1), parameterPath: z.string().optional(), reviewStatus: z.enum(["needs-review", "approved", "rejected"]), createdAt: z.string().datetime() });
export const KnowledgeBibleSchema = z.object({ version: z.number().int().positive(), updatedAt: z.string().datetime(), findings: z.array(KnowledgeFindingSchema), iterations: z.array(z.object({ id: z.string().uuid(), referenceId: z.string().uuid(), comparisonId: z.string().uuid().optional(), proposalId: z.string().uuid().optional(), label: z.string(), measurements: z.record(z.string(), z.number()), createdAt: z.string().datetime() })) });
export const AnalysisFocusSchema = z.enum(["fighter-movement", "fighter-collision", "wall-collision", "projectile-movement", "visual-effects", "audio-timing", "pacing", "camera-motion"]);
export const AutomaticTimelineEventSchema = z.object({ timestampMs: z.number().nonnegative(), endTimestampMs: z.number().nonnegative().optional(), type: z.enum(["contact", "separation", "wall-approach", "wall-bounce", "projectile-like-motion", "motion-burst", "scene-change", "audio-transient"]), observation: z.string(), confidence: z.number().min(0).max(1) });
export const AutomaticAnalysisSchema = z.object({
  id: z.string().uuid(), referenceId: z.string().uuid(), provider: z.literal("local-opencv-motion"), status: z.enum(["completed", "needs-review", "failed"]),
  summary: z.string(), detectedFocus: z.array(AnalysisFocusSchema), confidence: z.number().min(0).max(1),
  entities: z.array(TrackedEntitySchema), metrics: MotionMetricsSchema, timeline: z.array(AutomaticTimelineEventSchema),
  diagnostics: z.object({ sampledFrames: z.number().int().nonnegative(), sceneChanges: z.number().int().nonnegative(), contactEvents: z.number().int().nonnegative(), wallEvents: z.number().int().nonnegative(), projectileCandidates: z.number().int().nonnegative(), cameraMotionScore: z.number().nonnegative(), trackingCoverage: z.number().min(0).max(1), limitations: z.array(z.string()) }),
  createdAt: z.string().datetime(),
});

export const GeminiObservationSchema = z.object({
  timestampMs: z.number().nonnegative(),
  category: AnalysisFocusSchema,
  observation: z.string().min(1),
  evidence: z.string().min(1),
  confidence: z.number().min(0).max(1),
  suggestedParameterPath: z.string().min(1).optional(),
});
export const GeminiVideoAnalysisSchema = z.object({
  id: z.string().uuid(), referenceId: z.string().uuid(), provider: z.literal("google-gemini-video"), model: z.string().min(1),
  summary: z.string().min(1), observations: z.array(GeminiObservationSchema).max(24), limitations: z.array(z.string()), createdAt: z.string().datetime(),
});
export const GeminiVideoResponseSchema = GeminiVideoAnalysisSchema.pick({ summary: true, observations: true, limitations: true });

export type ReferenceStatus = z.infer<typeof ReferenceStatusSchema>;
export type ClipCategory = z.infer<typeof ClipCategorySchema>;
export type AnnotationType = z.infer<typeof AnnotationTypeSchema>;
export type ReferenceVideo = z.infer<typeof ReferenceVideoSchema>;
export type ReferenceClip = z.infer<typeof ReferenceClipSchema>;
export type ReferenceAnnotation = z.infer<typeof ReferenceAnnotationSchema>;
export type TrackedFrame = z.infer<typeof TrackedFrameSchema>;
export type TrackedEntity = z.infer<typeof TrackedEntitySchema>;
export type MotionMetrics = z.infer<typeof MotionMetricsSchema>;
export type GapItem = z.infer<typeof GapItemSchema>;
export type VideoComparison = z.infer<typeof VideoComparisonSchema>;
export type ParameterProposal = z.infer<typeof ParameterProposalSchema>;
export type KnowledgeFinding = z.infer<typeof KnowledgeFindingSchema>;
export type KnowledgeBible = z.infer<typeof KnowledgeBibleSchema>;
export type AnalysisFocus = z.infer<typeof AnalysisFocusSchema>;
export type AutomaticTimelineEvent = z.infer<typeof AutomaticTimelineEventSchema>;
export type AutomaticAnalysis = z.infer<typeof AutomaticAnalysisSchema>;
export type GeminiObservation = z.infer<typeof GeminiObservationSchema>;
export type GeminiVideoAnalysis = z.infer<typeof GeminiVideoAnalysisSchema>;

export interface VideoTrackingProvider { initialize(videoPath: string, initialAnnotations: ReferenceAnnotation[]): Promise<{ id: string }>; track(session: { id: string }, startFrame: number, endFrame: number): Promise<TrackedEntity[]>; correct(session: { id: string }, corrections: ReferenceAnnotation[]): Promise<void>; }
export interface VideoAnalysisProvider { analyzeReference(request: { referenceId: string; clipId?: string; explicitUploadConsent: boolean }): Promise<unknown>; compareVideos(request: { referenceId: string; renderId: string; explicitUploadConsent: boolean }): Promise<unknown>; }
