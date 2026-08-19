import { createReadStream, createWriteStream, readFileSync } from "node:fs";
import { access, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { fighterList } from "@republic-rumble/content";
import { ReferenceLab } from "@republic-rumble/reference-lab";
import { AnnotationTypeSchema, ClipCategorySchema } from "@republic-rumble/reference-schema";
import { reloadBalanceConfiguration, runBattleBatch, type BatchSimulationOptions } from "@republic-rumble/sim";

const apiOnly = process.argv.includes("--api-only");
const port = Number(process.env.RR_API_PORT ?? (apiOnly ? 8787 : 8788));
const distributionDirectory = fileURLToPath(new URL("../dist/", import.meta.url));
const workspace = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
try { for (const rawLine of readFileSync(path.join(workspace, ".env"), "utf8").split(/\r?\n/)) { const line = rawLine.trim(); if (!line || line.startsWith("#")) continue; const separator = line.indexOf("="); if (separator < 1) continue; const key = line.slice(0, separator).trim(); const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, "$2"); if (process.env[key] === undefined) process.env[key] = value; } } catch { /* .env is optional */ }
const lab = new ReferenceLab(workspace);

function sendJson(response: ServerResponse, statusCode: number, value: unknown): void { response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); response.end(JSON.stringify(value)); }
async function readJson(request: IncomingMessage, maxBytes = 1_048_576): Promise<unknown> { const chunks: Buffer[] = []; let size = 0; for await (const chunk of request) { const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array); size += buffer.length; if (size > maxBytes) throw new Error("Request terlalu besar"); chunks.push(buffer); } return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown; }
const record = (value: unknown): Record<string, unknown> => { if (!value || typeof value !== "object") throw new Error("Payload tidak valid"); return value as Record<string, unknown>; };
function parseBatchOptions(value: unknown): BatchSimulationOptions { const input = record(value); return { fighterA: String(input.fighterA ?? ""), fighterB: String(input.fighterB ?? ""), battleCount: Number(input.battleCount) }; }

async function receiveUpload(request: IncomingMessage): Promise<string> {
  const extensionByType: Record<string, string> = { "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm" }; const extension = extensionByType[String(request.headers["content-type"] ?? "").split(";")[0] ?? ""];
  if (!extension) throw new Error("Format upload tidak didukung"); await mkdir(lab.store.paths.uploads, { recursive: true }); const temporary = path.join(lab.store.paths.uploads, `${randomUUID()}${extension}`); await pipeline(request, createWriteStream(temporary, { flags: "wx" })); return temporary;
}

const contentTypes: Record<string, string> = { ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".json": "application/json; charset=utf-8" };
async function serveFile(request: IncomingMessage, response: ServerResponse, file: string): Promise<void> {
  const metadata = await stat(file); const range = request.headers.range; const type = contentTypes[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  if (range) { const match = /^bytes=(\d*)-(\d*)$/.exec(range); if (!match) { response.writeHead(416); response.end(); return; } const start = match[1] ? Number(match[1]) : 0; const end = match[2] ? Math.min(Number(match[2]), metadata.size - 1) : metadata.size - 1; if (start > end || start >= metadata.size) { response.writeHead(416, { "Content-Range": `bytes */${metadata.size}` }); response.end(); return; } response.writeHead(206, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": `bytes ${start}-${end}/${metadata.size}`, "Content-Length": String(end - start + 1) }); createReadStream(file, { start, end }).pipe(response); return; }
  response.writeHead(200, { "Content-Type": type, "Content-Length": String(metadata.size), "Accept-Ranges": "bytes" }); createReadStream(file).pipe(response);
}
function safeMediaPath(relative: string): string { const decoded = decodeURIComponent(relative); const absolute = path.resolve(workspace, decoded); const allowed = [lab.store.paths.root, path.join(workspace, "renders")].some((root) => absolute === root || absolute.startsWith(`${root}${path.sep}`)); if (!allowed) throw new Error("Media path ditolak"); return absolute; }
function capture(match: RegExpExecArray, index: number): string { const value = match[index]; if (!value) throw new Error("URL parameter tidak valid"); return value; }
async function listRenders(): Promise<Array<{ id: string; name: string; path: string }>> { const directory = path.join(workspace, "renders"); const names = await readdir(directory).catch(() => []); return names.filter((name) => [".mp4", ".mov", ".webm"].includes(path.extname(name).toLowerCase())).map((name) => ({ id: name, name, path: path.relative(workspace, path.join(directory, name)) })); }

async function handleApi(request: IncomingMessage, response: ServerResponse, url: URL): Promise<boolean> {
  if (!url.pathname.startsWith("/api/")) return false;
  if (request.method === "GET" && url.pathname === "/api/health") { sendJson(response, 200, { ok: true }); return true; }
  if (request.method === "GET" && url.pathname === "/api/integrations/gemini") { sendJson(response, 200, { configured: Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY), model: process.env.GEMINI_MODEL ?? "gemini-3.6-flash" }); return true; }
  if (request.method === "GET" && url.pathname === "/api/fighters") { sendJson(response, 200, fighterList.map((fighter) => ({ id: fighter.id, displayName: fighter.displayName, portrait: fighter.portrait, maxHp: fighter.stats.maxHp }))); return true; }
  if (request.method === "POST" && url.pathname === "/api/simulations/batch") { sendJson(response, 200, await runBattleBatch(parseBatchOptions(await readJson(request)))); return true; }
  if (request.method === "GET" && url.pathname === "/api/references") { sendJson(response, 200, await lab.store.listReferences()); return true; }
  if (request.method === "GET" && url.pathname === "/api/knowledge-bible") { sendJson(response, 200, await lab.store.bible()); return true; }
  if (request.method === "GET" && url.pathname === "/api/renders") { sendJson(response, 200, await listRenders()); return true; }
  if (request.method === "GET" && url.pathname.startsWith("/api/reference-media/")) { await serveFile(request, response, safeMediaPath(url.pathname.slice("/api/reference-media/".length))); return true; }
  if (request.method === "POST" && url.pathname === "/api/references/import") { if (request.headers["x-reference-confirmed"] !== "true") throw new Error("Konfirmasi hak penggunaan dan privasi wajib dicentang"); const useGemini = request.headers["x-gemini-analyze"] === "true"; const geminiConsent = request.headers["x-gemini-upload-consent"] === "true"; if (useGemini && !geminiConsent) throw new Error("Persetujuan upload video ke Google Gemini wajib dicentang"); if (useGemini && !process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) throw new Error("GEMINI_API_KEY belum tersedia di .env"); const temporary = await receiveUpload(request); try { const imported = await lab.import({ sourcePath: temporary, title: decodeURIComponent(String(request.headers["x-reference-title"] ?? "Untitled reference")), confirmedRights: true }); sendJson(response, 201, imported); void (async () => { try { await lab.analyzeAutomatic(imported.id); if (useGemini) await lab.analyzeGemini(imported.id, { explicitUploadConsent: geminiConsent }); } catch (error: unknown) { process.stderr.write(`Automatic analysis ${imported.id} failed: ${error instanceof Error ? error.message : String(error)}\n`); } })(); } finally { await rm(temporary, { force: true }); } return true; }

  const detailMatch = /^\/api\/references\/([0-9a-f-]+)$/.exec(url.pathname);
  if (request.method === "GET" && detailMatch) { sendJson(response, 200, await lab.store.getReference(capture(detailMatch, 1))); return true; }
  const actionMatch = /^\/api\/references\/([0-9a-f-]+)\/(prepare|clips|annotations|analyze-local|analyze-auto|analyze-gemini|comparisons|proposals)$/.exec(url.pathname);
  if (request.method === "POST" && actionMatch) { const id = capture(actionMatch, 1); const action = capture(actionMatch, 2); const body = action === "prepare" || action === "analyze-local" || action === "analyze-auto" ? {} : record(await readJson(request)); let result: unknown;
    if (action === "prepare") result = await lab.prepare(id);
    else if (action === "clips") result = await lab.clip(id, { name: String(body.name ?? "Selected clip"), category: ClipCategorySchema.parse(body.category ?? "other"), startMs: Number(body.startMs), endMs: Number(body.endMs) });
    else if (action === "annotations") result = await lab.annotate({ id: randomUUID(), referenceId: id, frame: Number(body.frame), timestampMs: Number(body.timestampMs), type: AnnotationTypeSchema.parse(body.type), geometry: body.geometry, label: body.label, createdAt: new Date().toISOString() });
    else if (action === "analyze-local") result = await lab.analyze(id);
    else if (action === "analyze-auto") result = await lab.analyzeAutomatic(id);
    else if (action === "analyze-gemini") result = await lab.analyzeGemini(id, { explicitUploadConsent: body.explicitUploadConsent === true });
    else if (action === "comparisons") result = await lab.compare(id, String(body.renderId));
    else result = await lab.propose(id, Number(body.gapIndex));
    sendJson(response, 200, result); return true;
  }
  const clipMatch = /^\/api\/clips\/([0-9a-f-]+)\/(slow-motion|frames|contact-sheet)$/.exec(url.pathname);
  if (request.method === "POST" && clipMatch) { const clipId = capture(clipMatch, 1); const clipAction = capture(clipMatch, 2); const result = clipAction === "slow-motion" ? await lab.slowMotion(clipId) : clipAction === "frames" ? await lab.frames(clipId) : await lab.contactSheet(clipId); sendJson(response, 200, { path: result }); return true; }
  const proposalMatch = /^\/api\/proposals\/([0-9a-f-]+)\/(approve|reject|apply|revert)$/.exec(url.pathname);
  if (request.method === "POST" && proposalMatch) { const proposalId = capture(proposalMatch, 1); const proposalAction = capture(proposalMatch, 2); const result = proposalAction === "approve" ? await lab.setProposalStatus(proposalId, "approved") : proposalAction === "reject" ? await lab.setProposalStatus(proposalId, "rejected") : proposalAction === "apply" ? await lab.applyProposal(proposalId) : await lab.revertProposal(proposalId); reloadBalanceConfiguration(); sendJson(response, 200, result); return true; }
  sendJson(response, 404, { error: "API route tidak ditemukan" }); return true;
}

async function serveStatic(request: IncomingMessage, response: ServerResponse, url: URL): Promise<void> { if (apiOnly) { sendJson(response, 404, { error: "Not found" }); return; } const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1); let file = path.resolve(distributionDirectory, relative); if (!file.startsWith(distributionDirectory)) file = path.join(distributionDirectory, "index.html"); try { await access(file); } catch { file = path.join(distributionDirectory, "index.html"); } await serveFile(request, response, file); }

const server = createServer(async (request, response) => { try { const url = new URL(request.url ?? "/", "http://localhost"); if (await handleApi(request, response, url)) return; await serveStatic(request, response, url); } catch (error: unknown) { sendJson(response, 400, { error: error instanceof Error ? error.message : String(error) }); } });
async function boot(): Promise<void> { await lab.store.initialize(); if (!apiOnly) await readFile(path.join(distributionDirectory, "index.html"), "utf8"); server.listen(port, "127.0.0.1", () => process.stdout.write(`${apiOnly ? "Simulation API" : "Republic Rumble Studio"} ready at http://127.0.0.1:${String(port)}\n`)); }
void boot().catch((error: unknown) => { process.stderr.write(`Studio failed to start: ${error instanceof Error ? error.message : String(error)}\n`); process.exitCode = 1; });
