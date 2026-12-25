// Link targets in the body, as the frame's Markdown renderer hands them over (`#link:<target>`,
// already percent-decoded): what they name, and how a path is walked. Pure functions, except
// `walk`, which asks a lookup function for the children of a node.

export type Target =
  | { kind: "id"; id: string; anchor: string }
  | { kind: "path"; from: "parent" | "root"; segments: string[]; anchor: string; bare: boolean; md?: string }
  | { kind: "dead"; anchor: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What a link target names. Paths are relative to the folder that holds the node's file (its parent),
 * like links in the file system; a leading `/` starts at the root of the view; `/_id/<uuid>` names an
 * object. `.` is skipped, `..` goes up (above the start the link leads nowhere), a trailing `.md` is
 * cut (`md` keeps the full last name, for a Markdown file of that name). `bare`: a single name without
 * `/`, which may also be a reference to a name (later).
 */
export function classify(target: string): Target {
  let t = String(target ?? "");
  let anchor = "";
  const hash = t.indexOf("#");
  if (hash >= 0) { anchor = t.slice(hash + 1); t = t.slice(0, hash); }
  const idm = /^\/_id\/([^/]+)\/?$/.exec(t);
  if (idm) return UUID.test(idm[1]) ? { kind: "id", id: idm[1].toLowerCase(), anchor } : { kind: "dead", anchor };
  const from = t.startsWith("/") ? "root" : "parent";
  const parts = t.split("/").filter((s) => s !== "");
  if (!parts.length) return { kind: "dead", anchor };
  const segments: string[] = [];
  for (const raw of parts) {
    const s = raw.normalize("NFC");
    if (s === ".") continue;
    if (s === "..") { if (!segments.length) return { kind: "dead", anchor }; segments.pop(); continue; }
    segments.push(s);
  }
  if (!segments.length) return { kind: "dead", anchor };
  const last = segments.length - 1;
  let md: string | undefined;
  if (segments[last].endsWith(".md") && segments[last].length > 3) { md = segments[last]; segments[last] = segments[last].slice(0, -3); }
  return { kind: "path", from, segments, anchor, bare: parts.length === 1 && !t.includes("/"), ...(md ? { md } : {}) };
}

/** A child as the kernel lists it (the fields the walk needs). */
export type Child = { node: string; name?: string; pathName?: string; fallbackName?: string; displayName?: string; file?: boolean; id?: string; type?: string };

/** The name of a node or file in paths: the kernel's pathName, else the fallback name, else the name. */
export const pathOf = (c: { pathName?: string; fallbackName?: string; name?: string }) => c.pathName ?? c.fallbackName ?? c.name;

/**
 * Whether a child carries this name in paths. With `pathName` (the kernel's name in paths, collisions
 * resolved as in FUSE) only that counts; without it, the name or the fallback name used on collisions.
 */
export function named(c: Child, segment: string): boolean {
  const n = (s?: string) => (s ?? "").normalize("NFC");
  if (c.pathName != null) return n(c.pathName) === segment;
  return n(c.name) === segment || (c.fallbackName != null && n(c.fallbackName) === segment);
}

/** The entry type of a view with every type that descends from it, from the list of types. */
export function kindsOf(entry: string, list: unknown): Set<string> {
  const kinds = new Set([entry]);
  const types = (Array.isArray(list) ? list : []) as { type?: string; extends?: string | null }[];
  // the list has no order: pass over it until nothing is added
  for (let n = 0; n !== kinds.size;) {
    n = kinds.size;
    for (const x of types) if (x?.type && x.extends && kinds.has(x.extends)) kinds.add(x.type);
  }
  return kinds;
}

/**
 * The node an object has in a view, from its chain of nodes (`locate`); null when it has none there.
 * The kernel also answers for an object the view does not show, with a chain of only the object
 * itself. Alone at the top of a view stand objects of its entry type or of a type below it
 * (`kinds`), so an object without such a type gives it away. `types`: the types known of the object
 * besides the one the chain names. Without `kinds` every chain counts.
 */
export function placed(chain: unknown, kinds: Set<string> | null = null, types: string[] = []): string | null {
  if (!Array.isArray(chain) || !chain.length) return null;
  const { node, type } = (chain[chain.length - 1] ?? {}) as { node?: unknown; type?: unknown };
  if (typeof node !== "string" || !node) return null;
  if (chain.length > 1 || !kinds || typeof type !== "string" || !type) return node;
  return [type, ...types].some((x) => kinds.has(x)) ? node : null;
}

/**
 * Walks segments from `start` (a node id; "" is the root). `children(node)` answers the children of
 * a node (callers cache per folder). The walk ends on a node, or null when a segment is missing or
 * the path runs through a file. A first segment equal to `self.name` starts at `self` (links begin
 * with the node's own name) without asking the parent.
 */
export async function walk(
  start: string,
  segments: string[],
  children: (node: string) => Promise<Child[]>,
  self?: { node: string; name: string },
  md?: string,
): Promise<Child | null> {
  let at: Child = { node: start };
  let rest = segments;
  if (self && rest.length && rest[0] === self.name.normalize("NFC")) { at = { node: self.node, name: self.name }; rest = rest.slice(1); }
  for (let i = 0; i < rest.length; i++) {
    if (at.file) return null;
    const kids = await children(at.node);
    // the last segment with `.md` cut names a node; failing that, a Markdown file of the full name
    const next = kids.find((c) => named(c, rest[i])) ?? (i === rest.length - 1 && md ? kids.find((c) => c.file && named(c, md)) : undefined);
    if (!next) return null;
    at = next;
  }
  return at;
}
