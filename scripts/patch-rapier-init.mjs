import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rapierDirectory = path.join(
  workspaceRoot,
  "packages",
  "sim",
  "node_modules",
  "@dimforge",
  "rapier2d-compat",
);
const originalStart = "yield TA(hg.toByteArray(";
const patchedStart = "yield TA({module_or_path:hg.toByteArray(";
const originalEnd = ".buffer)}))}function Ug";
const patchedEnd = ".buffer})}))}function Ug";

for (const filename of ["rapier.mjs", "rapier.cjs"]) {
  const filePath = path.join(rapierDirectory, filename);
  const source = await readFile(filePath, "utf8");

  if (source.includes(patchedStart) && source.includes(patchedEnd)) {
    continue;
  }
  if (!source.includes(originalStart) || !source.includes(originalEnd)) {
    throw new Error(
      `Rapier init wrapper changed in ${filename}; review the local compatibility patch before installing.`,
    );
  }

  const patched = source
    .replace(originalStart, patchedStart)
    .replace(originalEnd, patchedEnd);
  await writeFile(filePath, patched, "utf8");
}
