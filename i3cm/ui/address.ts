// The page address: #p=<page>&a=<aspect>&n=<node>[&v=<version>][&q=<query>]. Pure functions.

export type Address = { a: string; n: string; v: number | null; q: string };
export type Parsed = { ok: true; address: Address | null } | { ok: false; reason: "address-invalid" };

/** The page key the frame uses for this page; `wiki/main` with named pages, `wiki` before. */
export const PAGE_KEYS = ["wiki/main", "wiki"];

/**
 * Reads a hash. Without `a` the page offers the views (address null). An address with `a` but no
 * `n` is the root of the view. `v` must be a positive integer.
 */
export function parseAddress(hash: string): Parsed {
  const h = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const a = h.get("a");
  if (a == null || a === "") return h.has("v") || h.has("n") ? { ok: false, reason: "address-invalid" } : { ok: true, address: null };
  const raw = h.get("v");
  let v: number | null = null;
  if (raw != null) {
    if (!/^[1-9][0-9]{0,15}$/.test(raw)) return { ok: false, reason: "address-invalid" };
    v = Number(raw);
  }
  return { ok: true, address: { a, n: h.get("n") ?? "", v, q: h.get("q") ?? "" } };
}

/** The hash of an address on the page `page` (the key the frame shows the page under). */
export function formatAddress(page: string, ad: Partial<Address> | null): string {
  const p = new URLSearchParams({ p: page });
  if (ad?.a) {
    p.set("a", ad.a);
    if (ad.n) p.set("n", ad.n);
    if (ad.v != null) p.set("v", String(ad.v));
    if (ad.q) p.set("q", ad.q);
  }
  return `#${p.toString()}`;
}

/** The lasting address of an object: the view `_id`, node `o:<uuid>` in lower case. */
export function objectAddress(page: string, id: string): string {
  return formatAddress(page, { a: "_id", n: `o:${String(id).toLowerCase()}` });
}
