// The search of the page: the request of GET /v1/search and what its answer shows. Pure functions.
import type { Address } from "./address.ts";
import { placed } from "./links.ts";
import { entryOf } from "./object-view-model.ts";

/** Hits per page; characters from which typing searches; the wait after the last key, in ms. */
export const HITS = 20, TYPED = 3, WAIT = 150;

/** A text of the module by key, or the server's own words. */
export type Note = { key: string; args?: Record<string, unknown> } | { text: string };
export type Hit = {
  id: string; name: string; type: string; types: string[]; icon: string | null;
  snippet: { text: string; mark: boolean }[];
  truncated: boolean;
};

/**
 * The path of one page of hits. The words go to the kernel as typed. The last word also matches as
 * the start of a word, and default views come as declared, so that typing runs no module code.
 */
export function searchPath(q: string, all = false, after: string | null = null): string {
  const p = new URLSearchParams({ q: q.trim(), prefix: "true", limit: String(HITS), views: "declared" });
  if (all) p.set("all", "true");
  if (after) p.set("after", after);
  return `/v1/search?${p}`;
}

/** Whether a text is searched: when typed from TYPED characters on, with Enter from one. */
export function searches(text: string, typed: boolean): boolean {
  return [...text.trim()].length >= (typed ? TYPED : 1);
}

/** The marker of the next page in the answer's headers, or null at the end. */
export function nextMarker(headers: { get(name: string): string | null | undefined } | null | undefined): string | null {
  return headers?.get("i3cm-next") || null;
}

/** The snippet in parts: what stands between `**` matched. Text only. */
export function snippetParts(snippet: unknown): { text: string; mark: boolean }[] {
  if (typeof snippet !== "string") return [];
  return snippet.split("**").map((text, i) => ({ text, mark: i % 2 === 1 })).filter((p) => p.text);
}

/** The hits of an answer: name, type and icon from the first default view, else from the hit itself. */
export function hitsOf(body: unknown): Hit[] {
  const hits = (body as { hits?: unknown } | null)?.hits;
  if (!Array.isArray(hits)) return [];
  return hits.filter((h) => h && typeof h.id === "string").map((h) => {
    const entry = entryOf(Array.isArray(h.defaultViews) ? h.defaultViews[0] : null);
    const types = Array.isArray(h.types) ? h.types.filter((t: unknown) => typeof t === "string") : [];
    return {
      id: h.id,
      name: entry?.name || (typeof h.displayName === "string" && h.displayName.trim()) || h.id.slice(0, 8),
      type: entry?.type ?? types[0] ?? "",
      types,
      icon: entry?.icon ?? null,
      snippet: snippetParts(h.snippet),
      truncated: h.truncated === true,
    };
  });
}

/** The line above the hits; `shown`: the hits listed so far. */
export function countLine(body: unknown, q: string, shown: number): Note {
  const b = body as { total?: unknown; totalAtLeast?: unknown } | null;
  if (!shown) return { key: "wiki-search-none", args: { q } };
  if (typeof b?.totalAtLeast === "number") return { key: "wiki-search-at-least", args: { n: b.totalAtLeast } };
  const n = typeof b?.total === "number" ? b.total : shown;
  return n === 1 ? { key: "wiki-search-one" } : { key: "wiki-search-count", args: { n } };
}

const WARNINGS: Record<string, Note> = {
  "config.fallback": { key: "wiki-search-note-fallback" },
  "config.unknown": { key: "wiki-search-note-unknown" },
  "search.no_default_view": { key: "wiki-search-note-no-view" },
};

/** What the answer warns about, each once, so that few hits do not read as "nothing there". */
export function notesOf(body: unknown): Note[] {
  const b = body as { complete?: unknown; progress?: unknown; rebuilding?: unknown; warnings?: unknown } | null;
  const out: Note[] = [];
  if (b?.complete === false) out.push({ key: "wiki-search-note-building", args: { p: b.progress ?? 0 } });
  if (b?.rebuilding === true) out.push({ key: "wiki-search-note-rebuilding" });
  const seen = new Set<string>();
  for (const w of Array.isArray(b?.warnings) ? b.warnings : []) {
    const id = typeof w === "string" ? w : w?.id;
    if (typeof id !== "string" || seen.has(id)) continue;
    seen.add(id);
    const words = [w?.description, w?.hint].filter((s) => typeof s === "string" && s).join(" ");
    out.push(Object.hasOwn(WARNINGS, id) ? WARNINGS[id] : words ? { text: words } : { key: "wiki-search-note-other", args: { id } });
  }
  return out;
}

/**
 * Where a hit leads: its node in the view shown (from `locate`; `kinds` and `types` as in `placed`),
 * else the lasting address of the object.
 */
export function hitTarget(id: string, view: string, chains: unknown, kinds: Set<string> | null = null, types: string[] = []): Address {
  const node = view && view !== "_id" ? placed((chains as Record<string, unknown> | null)?.[id], kinds, types) : null;
  return node ? { a: view, n: node, v: null, q: "" } : { a: "_id", n: `o:${id.toLowerCase()}`, v: null, q: "" };
}
