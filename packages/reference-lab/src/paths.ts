import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ReferencePaths {
  workspace: string;
  root: string;
  raw: string;
  proxy: string;
  clips: string;
  slowMotion: string;
  frames: string;
  contactSheets: string;
  tracking: string;
  analysis: string;
  comparisons: string;
  uploads: string;
  backups: string;
  store: string;
  knowledgeBible: string;
  balanceOverrides: string;
}

export function createReferencePaths(workspace = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")): ReferencePaths {
  const root = path.join(workspace, "references");
  const analysis = path.join(root, "analysis");
  return {
    workspace,
    root,
    raw: path.join(root, "raw"),
    proxy: path.join(root, "proxy"),
    clips: path.join(root, "clips"),
    slowMotion: path.join(root, "slow-motion"),
    frames: path.join(root, "frames"),
    contactSheets: path.join(root, "contact-sheets"),
    tracking: path.join(root, "tracking"),
    analysis,
    comparisons: path.join(root, "comparisons"),
    uploads: path.join(analysis, "uploads"),
    backups: path.join(analysis, "backups"),
    store: path.join(analysis, "store.json"),
    knowledgeBible: path.join(analysis, "knowledge-bible.json"),
    balanceOverrides: path.join(workspace, "config", "balance-overrides.json"),
  };
}

export const REFERENCE_PATHS = createReferencePaths();

