// The kernel's view file: an optional front matter block (`key: <JSON value>` per line, not general
// YAML) and the Markdown body. Pure functions.

export type FrontMatter = {
  /** Keys in the order of the file, values parsed. */
  entries: [string, unknown][];
  /** Lines that are not `key: <JSON>`, kept as they are. */
  bad: string[];
};
export type View = { front: FrontMatter | null; body: string; source: string };

const BLOCK = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const LINE = /^([A-Za-z_][A-Za-z0-9_.:-]*):[ \t]?(.*)$/;

/** Splits the view file; `front` is null when there is no front matter block. */
export function parseView(md: string): View {
  const source = String(md ?? "");
  const m = BLOCK.exec(source);
  if (!m) return { front: null, body: source, source };
  return { front: parseFrontMatter(m[1]), body: source.slice(m[0].length), source };
}

export function parseFrontMatter(text: string): FrontMatter {
  const entries: [string, unknown][] = [];
  const bad: string[] = [];
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = LINE.exec(line);
    if (!m) { bad.push(line); continue; }
    try { entries.push([m[1], JSON.parse(m[2])]); } catch { bad.push(line); }
  }
  return { entries, bad };
}

/** A value of the front matter by key, or undefined. */
export function get(front: FrontMatter | null, key: string): unknown {
  return front?.entries.find(([k]) => k === key)?.[1];
}

/** The front matter of an older version, from the object at that version (attributes of its parts). */
type ObjectAt = {
  id?: string; room?: string; _version?: number; content?: { filename?: unknown } | null;
  types?: { type?: string; implied?: boolean }[];
  parts?: { type?: string; attributes?: Record<string, unknown> }[];
} | null;
export function frontOf(obj: ObjectAt, current: FrontMatter, version: number): FrontMatter {
  // id, types, room and version as they were, written as the kernel writes them (all types, the
  // implied ones too); other system values from the current state
  const types = Array.isArray(obj?.types) ? obj!.types.filter((t) => typeof t.type === "string").map((t) => t.type as string) : null;
  const filename = obj?.content && typeof obj.content.filename === "string" ? obj.content.filename : null;
  const own = new Set(["_version", ...(obj?.id ? ["_id"] : []), ...(types ? ["_type"] : []), ...(obj?.room ? ["_room"] : []), ...(obj ? ["_content.filename"] : [])]);
  const sys: [string, unknown][] = [];
  if (obj?.id) sys.push(["_id", obj.id]);
  if (types) sys.push(["_type", types]);
  if (obj?.room) sys.push(["_room", obj.room]);
  sys.push(...current.entries.filter(([k]) => k.startsWith("_") && !own.has(k)));
  if (filename) sys.push(["_content.filename", filename]);
  // as in the kernel's front matter: values that are null are left out, a later part wins
  const attrs = new Map<string, unknown>();
  for (const p of obj?.parts ?? []) for (const [k, v] of Object.entries(p.attributes ?? {})) if (v != null) attrs.set(k, v);
  return { entries: [...sys, ["_version", typeof obj?._version === "number" ? obj._version : version], ...attrs], bad: [] };
}

/** Whether the text served for version `v` is the current state, so the older one must be fetched. */
export function needsOlder(front: FrontMatter | null, v: number | null): boolean {
  return v != null && !!front && get(front, "_version") !== v;
}
