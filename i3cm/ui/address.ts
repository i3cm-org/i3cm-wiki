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
    if (ad.n) out.push(`n=${put(ad.n)}`);
    if (ad.v != null) out.push(`v=${ad.v}`);
    if (ad.q) out.push(`q=${put(ad.q)}`);
  }
  return `#${out.join("&")}`;
}

/** The lasting address of an object: the view `_id`, node `o:<uuid>` in lower case. */
export function objectAddress(page: string, id: string): string {
  return formatAddress(page, { a: "_id", n: `o:${String(id).toLowerCase()}` });
}
