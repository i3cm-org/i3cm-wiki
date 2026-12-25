// The page address: #p=<page>[&a=<aspect>][&n=<node>][&f=<file>][&v=<version>][&q=<query>][&all=1]. Pure functions.

/**
 * `f`: a file of the node, selected in the tree; `q`: the words searched, over everything the reader may
 * read; `all` (only with `q`): in all types.
 */
export type Address = { a: string; n: string; f?: string; v: number | null; q: string; all?: true };
export type Parsed = { ok: true; address: Address | null } | { ok: false; reason: "address-invalid" };

/** The key of this page in addresses; the frame also takes the old form `wiki`. */
export const PAGE_KEY = "wiki/main";

/**
 * Reads a hash. Without `a` and `q` the page offers the views (address null); `q` alone is a search
 * (`a` empty). An address with `a` but no `n` is the root of the view. `v` must be a positive
 * integer. A `q` of blanks counts as not given, as does any `all` but `all=1` beside a `q`. `f` counts
 * only beside `n`, as in the frame's tree.
 */
export function parseAddress(hash: string): Parsed {
  const h = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const a = h.get("a");
  const q = (h.get("q") ?? "").trim();
  const search: Pick<Address, "q" | "all"> = q && h.get("all") === "1" ? { q, all: true } : { q };
  if (a == null || a === "") {
    if (h.has("v") || h.has("n")) return { ok: false, reason: "address-invalid" };
    return { ok: true, address: q ? { a: "", n: "", v: null, ...search } : null };
  }
  const raw = h.get("v");
  let v: number | null = null;
  if (raw != null) {
    if (!/^[1-9][0-9]{0,15}$/.test(raw)) return { ok: false, reason: "address-invalid" };
    v = Number(raw);
  }
  const f = h.has("n") && h.get("f");
  return { ok: true, address: { a, n: h.get("n") ?? "", ...(f ? { f } : {}), v, ...search } };
}

/** A value as the frame writes it in addresses: encoded, but `/` and `:` left as they are. */
const put = (s: string) => encodeURIComponent(s).replace(/%2F/gi, "/").replace(/%3A/gi, ":");

/**
 * The hash of an address on the page `page` (the key the frame shows the page under). Read back by
 * parseAddress, which takes `/` and `:` encoded or not.
 */
export function formatAddress(page: string, ad: Partial<Address> | null): string {
  const out = [`p=${put(page)}`];
  if (ad?.a) {
    out.push(`a=${put(ad.a)}`);
    // the root is written, too: without `n` the frame's tree selects nothing
    out.push(`n=${put(ad.n ?? "")}`);
    if (ad.f) out.push(`f=${put(ad.f)}`);
    if (ad.v != null) out.push(`v=${ad.v}`);
  }
  if (ad?.q) {
    out.push(`q=${put(ad.q)}`);
    if (ad.all) out.push("all=1");
  }
  return `#${out.join("&")}`;
}

/** The node an address names, at its version. */
export const nodeOf = (ad: Address): Address => ({ a: ad.a, n: ad.n, v: ad.v, q: "" });
/** An address without the search. */
export const withoutSearch = (ad: Address): Address => ({ ...nodeOf(ad), ...(ad.f ? { f: ad.f } : {}) });

/** The lasting address of an object: the view `_id`, node `o:<uuid>` in lower case. */
export function objectAddress(page: string, id: string): string {
  return formatAddress(page, { a: "_id", n: `o:${String(id).toLowerCase()}` });
}
