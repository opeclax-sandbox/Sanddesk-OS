#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const projectRoot = process.cwd();
const outputDir = path.join(projectRoot, "dist", "public");
const pagesDir = path.join(projectRoot, "docs");
const checkOnly = process.argv.includes("--check");
const skipBuild = process.argv.includes("--no-build");
const replaceIndex = process.argv.includes("--replace-index");
const preserveLanding = !replaceIndex;

async function listFiles(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(path.join(directory, entry.name), relative));
    else files.push(relative);
  }
  return files.sort();
}

async function sameFile(left, right) {
  try {
    const [leftStat, rightStat] = await Promise.all([stat(left), stat(right)]);
    if (!leftStat.isFile() || !rightStat.isFile() || leftStat.size !== rightStat.size) return false;
    const [leftData, rightData] = await Promise.all([readFile(left), readFile(right)]);
    return leftData.equals(rightData);
  } catch {
    return false;
  }
}

async function compareDirectories(source, destination) {
  const sourceFiles = (await listFiles(source)).filter((relative) => !(preserveLanding && relative === "index.html"));
  const destinationFiles = (await listFiles(destination).catch(() => [])).filter((relative) => relative !== ".nojekyll" && !(preserveLanding && relative === "index.html"));
  const sourceSet = new Set(sourceFiles);
  const changed = [];

  if (preserveLanding) {
    try { await stat(path.join(destination, "index.html")); } catch { changed.push("missing: index.html"); }
  }

  for (const relative of sourceFiles) {
    if (!(await sameFile(path.join(source, relative), path.join(destination, relative)))) changed.push(`updated: ${relative}`);
  }
  for (const relative of destinationFiles) {
    if (!sourceSet.has(relative)) changed.push(`extra: ${relative}`);
  }
  return changed;
}

if (!skipBuild) {
  console.log("[pages] Building static application...");
  execFileSync("pnpm", ["build:static"], { cwd: projectRoot, stdio: "inherit" });
}

const indexFile = path.join(outputDir, "index.html");
try { await stat(indexFile); } catch {
  console.error(`[pages] Missing build output: ${indexFile}`);
  process.exit(1);
}

if (checkOnly) {
  const differences = await compareDirectories(outputDir, pagesDir);
  if (differences.length) {
    console.error("[pages] docs/ is out of sync with dist/public/:");
    for (const difference of differences) console.error(`  - ${difference}`);
    process.exit(1);
  }
  console.log("[pages] docs/ is synchronized with dist/public/.");
  process.exit(0);
}

const landingFile = path.join(pagesDir, "index.html");
const existingLanding = preserveLanding ? await readFile(landingFile).catch(() => null) : null;
await rm(pagesDir, { recursive: true, force: true });
await mkdir(pagesDir, { recursive: true });
await cp(outputDir, pagesDir, { recursive: true });
if (existingLanding) await writeFile(landingFile, existingLanding);
await writeFile(path.join(pagesDir, ".nojekyll"), "", "utf8");
console.log(`[pages] Synchronized ${outputDir} -> ${pagesDir}`);
if (existingLanding) console.log("[pages] Preserved custom docs/index.html landing page.");
console.log("[pages] Review the generated files, then commit and push them to main.");
