import { z } from "zod";

const elementSchema = z.object({
  type: z.enum(["Heading", "Stack", "Button", "Grid", "Card", "Text", "Badge", "Image"]),
  props: z.record(z.string(), z.unknown()).optional(),
  children: z.array(z.string()).optional(),
  on: z.record(z.string(), z.unknown()).optional(),
}).strict();

const specSchema = z.object({
  root: z.string(),
  elements: z.record(z.string(), elementSchema),
}).strict();

export type GenUISpec = z.infer<typeof specSchema>;
export type GenUIElement = z.infer<typeof elementSchema>;

type Patch = { op: "add" | "replace" | "remove"; path: string; value?: unknown };

const forbiddenKeys = new Set(["__proto__", "prototype", "constructor"]);

function decodePointer(path: string): string[] | null {
  if (!path.startsWith("/") || path.length > 512) return null;
  const parts = path.slice(1).split("/").map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
  if (parts.some((part) => !part || forbiddenKeys.has(part))) return null;
  if (parts[0] !== "root" && parts[0] !== "elements") return null;
  if (parts[0] === "root" && parts.length !== 1) return null;
  if (parts[0] === "elements" && parts.length < 2) return null;
  return parts;
}

function applyPatch(target: Record<string, unknown>, patch: Patch): boolean {
  const parts = decodePointer(patch.path);
  if (!parts) return false;
  let parent: unknown = target;
  for (const part of parts.slice(0, -1)) {
    if (Array.isArray(parent)) {
      const index = Number(part);
      if (!Number.isInteger(index) || index < 0 || index >= parent.length) return false;
      parent = parent[index];
    } else if (parent && typeof parent === "object" && Object.prototype.hasOwnProperty.call(parent, part)) {
      parent = (parent as Record<string, unknown>)[part];
    } else {
      return false;
    }
  }

  const key = parts[parts.length - 1];
  if (Array.isArray(parent)) {
    if (patch.op === "add" && key === "-") {
      parent.push(patch.value);
      return true;
    }
    const index = Number(key);
    if (!Number.isInteger(index) || index < 0 || index > parent.length) return false;
    if (patch.op === "add") parent.splice(index, 0, patch.value);
    else if (patch.op === "replace" && index < parent.length) parent[index] = patch.value;
    else if (patch.op === "remove" && index < parent.length) parent.splice(index, 1);
    else return false;
    return true;
  }

  if (!parent || typeof parent !== "object") return false;
  const record = parent as Record<string, unknown>;
  const exists = Object.prototype.hasOwnProperty.call(record, key);
  if (patch.op === "add") record[key] = patch.value;
  else if (patch.op === "replace" && exists) record[key] = patch.value;
  else if (patch.op === "remove" && exists) delete record[key];
  else return false;
  return true;
}

function validateTree(spec: GenUISpec): boolean {
  const ids = Object.keys(spec.elements);
  if (!spec.root || ids.length === 0 || ids.length > 80 || !Object.prototype.hasOwnProperty.call(spec.elements, spec.root)) return false;
  if (ids.some((id) => !id || forbiddenKeys.has(id) || id.length > 100)) return false;

  for (const element of Object.values(spec.elements)) {
    if ((element.children ?? []).some((child) => !Object.prototype.hasOwnProperty.call(spec.elements, child))) return false;
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const walk = (id: string, depth: number): boolean => {
    if (depth > 12 || visiting.has(id)) return false;
    if (visited.has(id)) return true;
    const element = spec.elements[id];
    if (!element) return false;
    visiting.add(id);
    for (const child of element.children ?? []) {
      if (!walk(child, depth + 1)) return false;
    }
    visiting.delete(id);
    visited.add(id);
    return true;
  };
  return walk(spec.root, 0);
}

export function parseGenUISpec(source: string): GenUISpec | null {
  if (!source || source.length > 32000) return null;
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0 || lines.length > 100) return null;
  const target: Record<string, unknown> = { root: "", elements: {} };

  try {
    for (const line of lines) {
      const parsed = JSON.parse(line) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      const candidate = parsed as Record<string, unknown>;
      if (!["add", "replace", "remove"].includes(String(candidate.op)) || typeof candidate.path !== "string") return null;
      const patch = candidate as Patch;
      if (patch.op !== "remove" && !Object.prototype.hasOwnProperty.call(candidate, "value")) return null;
      if (!applyPatch(target, patch)) return null;
    }
    const parsed = specSchema.safeParse(target);
    if (!parsed.success || !validateTree(parsed.data)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
