import { describe, expect, it } from "vitest";
import { analyzeReferenceWithGemini } from "./gemini.js";
import { ReferenceStore } from "./store.js";

describe("Gemini video analysis guardrails", () => {
  it("refuses any remote upload without explicit per-video consent", async () => {
    const store = new ReferenceStore();
    await expect(analyzeReferenceWithGemini(store, "00000000-0000-4000-8000-000000000001", { explicitUploadConsent: false, apiKey: "unused" })).rejects.toThrow("Persetujuan upload");
  });
});
