// What the object view shows, from the front matter, the node and the type descriptions. Pure.
import type { FrontMatter } from "./frontmatter.ts";

export type AttrInfo = { label?: string; kind?: string };
/** Per type: attribute name → label and kind, in the order of the type. */
export type TypeInfo = Map<string, AttrInfo>;
export type Row = { key: string; label: string; value: unknown; kind: "text" | "number" | "date" | "bool" | "list" | "object" | "empty" };
export type ObjectModel = {
  title: string;
  types: string[];
  id: string | null;
  shortId: string;
  room: string | null;
  roomLabel: string;
  version: number | null;
  attributes: Row[];
  system: Row[];
  bad: string[];
};

/**
 * A type description of the kernel, read tolerantly: `attributes` as a list of `{name, label?,
 * vt?|valueType?|kind?}` or as a map name → kind. Unknown shapes give an empty map.
 */
export function typeInfo(desc: unknown): TypeInfo {
  const out: TypeInfo = new Map();
  // GET /v1/types/{t} answers {type: {attributes: [...]}, references}; a bare description is read too
  const d = desc as { type?: unknown; attributes?: unknown } | null;
  const inner = d && typeof d.type === "object" && d.type ? (d.type as { attributes?: unknown }) : d;
  const attrs = inner?.attributes;
  if (Array.isArray(attrs)) {
    for (const a of attrs) {
      if (!a || typeof a !== "object" || typeof (a as { name?: unknown }).name !== "string") continue;
      // the kernel describes no labels: the attribute name is the label
      const x = a as { name: string; vt?: unknown; valueType?: unknown; kind?: unknown };
      out.set(x.name, { kind: kindOf(x.vt ?? x.valueType ?? x.kind) });
    }
  } else if (attrs && typeof attrs === "object") {
    for (const [name, k] of Object.entries(attrs as Record<string, unknown>)) out.set(name, { kind: kindOf(k) });
  }
  return out;
}
function kindOf(k: unknown): string | undefined {
  if (typeof k === "string") return k;
  if (k && typeof k === "object") { const o = k as Record<string, unknown>; return typeof o.kind === "string" ? o.kind : typeof o.type === "string" ? o.type : undefined; }
  return undefined;
}

const isDateKind = (k?: string) => !!k && /date|time|stamp/i.test(k);

function rowKind(value: unknown, info?: AttrInfo): Row["kind"] {
  if (value == null || value === "") return "empty";
  if (Array.isArray(value)) return "list";
  if (typeof value === "boolean") return "bool";
  if (typeof value === "number") return "number";
  if (typeof value === "object") return "object";
  if (typeof value === "string" && isDateKind(info?.kind) && !Number.isNaN(Date.parse(value))) return "date";
  return "text";
}

/**
 * The model of the object view. Attributes in the order of the type descriptions (first type
 * first), then alphabetically; keys starting with `_` go to `system`. `displayName` of the node is
 * the title, else the first 8 characters of the id. `roomName`: the last name of the room's path,
 * empty when the reader may not read the room, then the first 8 characters of the room id.
 */
export function buildModel(front: FrontMatter, node: { displayName?: string } | null, types: TypeInfo[], roomName: string | null): ObjectModel {
  const map = new Map(front.entries);
  const str = (k: string) => (typeof map.get(k) === "string" ? (map.get(k) as string) : null);
  const id = str("_id");
  const t = map.get("_type");
  const typeList = Array.isArray(t) ? t.filter((x): x is string => typeof x === "string") : typeof t === "string" ? [t] : [];
  const room = str("_room");
  const ver = map.get("_version");
  const merged: TypeInfo = new Map();
  for (const ti of types) for (const [k, v] of ti) if (!merged.has(k)) merged.set(k, v);
  const order = [...merged.keys()];
  const own = front.entries.filter(([k]) => !k.startsWith("_")).map(([k]) => k);
  const keys = [...order.filter((k) => map.has(k)), ...own.filter((k) => !merged.has(k)).sort((a, b) => a.localeCompare(b))];
  const row = (k: string): Row => ({ key: k, label: merged.get(k)?.label ?? k, value: map.get(k), kind: rowKind(map.get(k), merged.get(k)) });
  const short = (s: string | null) => (s ? s.slice(0, 8) : "");
  return {
    title: node?.displayName?.trim() || short(id) || "",
    types: typeList,
    id,
    shortId: short(id),
    room,
    roomLabel: roomName?.trim() ? roomName.trim() : short(room),
    version: typeof ver === "number" ? ver : null,
    attributes: keys.map(row),
    system: front.entries.filter(([k]) => k.startsWith("_")).map(([k]) => row(k)),
    bad: front.bad,
  };
}

/** A value as text in the reader's language (dates and numbers localised, lists joined). */
export function showValue(r: Row, lang: string, yesNo: [string, string] = ["yes", "no"]): string {
  const v = r.value;
  switch (r.kind) {
    case "empty": return "";
    case "bool": return v ? yesNo[0] : yesNo[1];
    case "number": return new Intl.NumberFormat(lang).format(v as number);
    case "date": return new Intl.DateTimeFormat(lang, { dateStyle: "medium", ...(/T\d/.test(String(v)) ? { timeStyle: "short" } : {}) }).format(new Date(String(v)));
    case "list": return (v as unknown[]).map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : String(x))).join(", ");
    case "object": return JSON.stringify(v, null, 2);
    default: return String(v);
  }
}

/** One default view of an object: what the top line and its block show. */
export type Entry = {
  type: string; name: string; icon: string | null; description: string;
  fields: { label: string; value: string }[];
  views: { label: string; href: string }[];
};

// exactly the addresses the kernel gives icons: no `%` and no further `/`, so that the address can
// leave neither the icon directory nor the CSS value it is put in
const ICON = /^\/v1\/ui\/modules\/[A-Za-z0-9_-]+\/icons\/[A-Za-z0-9][A-Za-z0-9_.-]*\.svg$/;
const VIEW_HREF = /^#a=[^&\s]+&n=[^\s]*$/;

/** The address of an icon of a default view, or null when it is none. */
export const iconPath = (v: unknown): string | null => (typeof v === "string" && ICON.test(v) ? v : null);

/** An entry of the kernel's default views; null without a type. */
export function entryOf(raw: unknown): Entry | null {
  const e = raw as Record<string, unknown> | null;
  if (!e || typeof e !== "object" || typeof e.type !== "string" || !e.type) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") as Record<string, unknown>[] : []);
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    type: e.type,
    name: str(e.displayName).trim(),
    icon: iconPath(e.icon),
    description: str(e.description),
    fields: list(e.fields).filter((f) => f.label != null && f.label !== "" && f.value != null)
      .map((f) => ({ label: String(f.label), value: String(f.value) })),
    views: list(e.views).filter((v) => typeof v.href === "string" && VIEW_HREF.test(v.href))
      .map((v) => ({ label: String(v.label || v.aspect || ""), href: v.href as string })).filter((v) => v.label),
  };
}

/**
 * The top line from the answer of `default-views`: the entries in the kernel's order and the types
 * without one. Null without any entry; then the line shows name, types, room and version.
 */
export function defaultViews(answer: unknown, types: string[]): { entries: Entry[]; rest: string[] } | null {
  const raw = (answer as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(raw)) return null;
  const entries = raw.filter((e) => e?.general !== true).map(entryOf).filter((e): e is Entry => e !== null);
  if (!entries.length) return null;
  const shown = new Set(entries.map((e) => e.type));
  return { entries, rest: types.filter((t) => !shown.has(t)) };
}
