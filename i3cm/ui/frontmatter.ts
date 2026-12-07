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
export function frontOf(obj: { id?: string; parts?: { type?: string; attributes?: Record<string, unknown> }[] } | null, current: FrontMatter, version: number): FrontMatter {
  const sys = current.entries.filter(([k]) => k.startsWith("_") && k !== "_version");
  const attrs: [string, unknown][] = [];
  for (const p of obj?.parts ?? []) for (const [k, v] of Object.entries(p.attributes ?? {})) if (!attrs.some(([x]) => x === k)) attrs.push([k, v]);
  return { entries: [...sys, ["_version", version], ...attrs], bad: [] };
}
