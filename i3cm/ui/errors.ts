// What the page shows for a failed request. Pure function of the error the frame's api throws.

export type Shown = {
  /** Text key of the module's .ftl files. */
  key: string;
  /**
   * bar: the error bar; inline: in place of the content; band: the version band; address: the
   * address is invalid (the start of the view with a notice); none: nothing of its own, because
   * the frame's api ends the session on 401 and shows the sign-in itself; search: in place of the
   * hits.
   */
  where: "bar" | "inline" | "band" | "address" | "none" | "search";
  retry: boolean;
  /** The server's own words, shown in place of the text of `key`. */
  text?: string;
  /** The server's hint, shown under the message. */
  hint?: string;
};

type Failure = { status?: number; description?: string; hint?: string; name?: string; error_id?: string | null } | null;

/** `during`: what failed: the node or its view, the object at a version, or the search. */
export function describe(err: unknown, during: "node" | "version" | "search" = "node"): Shown {
  const e = err as Failure;
  const status = typeof e?.status === "number" ? e.status : null;
  if (during === "search") return describeSearch(e, status);
  if (status == null) return { key: "wiki-error-offline", where: "bar", retry: true };
  if (status === 401) return { key: "wiki-error-signed-out", where: "none", retry: false };
  if (status === 400 && e?.error_id === "aspect.bad_node") return { key: "wiki-address-invalid", where: "address", retry: false };
  if (status === 403 || status === 404) {
    return during === "version"
      ? { key: "wiki-version-not-visible", where: "band", retry: false }
      : { key: "wiki-not-found", where: "inline", retry: false };
  }
  if (status === 429) return { key: "wiki-error-busy", where: "bar", retry: true };
  return { key: "wiki-error-server", where: "bar", retry: true, ...(e?.hint ? { hint: e.hint } : {}) };
}

/** The kernel no longer knows the marker (of the search, of a list): sending it again fails again. */
export function lostMarker(err: unknown): boolean {
  const id = (err as Failure)?.error_id;
  return id === "search.bad_cursor" || id === "after.unknown";
}

/** A failed search: said in place of the hits, the node is not affected. */
function describeSearch(e: Failure, status: number | null): Shown {
  const hint = e?.hint ? { hint: e.hint } : {};
  // an answer that is no JSON arrived all the same
  if (status == null) return { key: e?.name === "SyntaxError" ? "wiki-error-server" : "wiki-error-offline", where: "search", retry: true };
  if (status === 401) return { key: "wiki-error-signed-out", where: "none", retry: false };
  // the query is refused in the server's words; the reader changes it. A marker that no longer fits
  // starts again from the first page
  if (status === 400) return { key: "wiki-search-refused", where: "search", retry: lostMarker(e), ...(e?.description ? { text: e.description } : {}), ...hint };
  if (status === 404 && e?.error_id === "request.unknown_path") return { key: "wiki-search-missing", where: "search", retry: false };
  if (status === 403 || status === 404) return { key: "wiki-search-denied", where: "search", retry: false };
  if (status === 503) return { key: "wiki-search-unavailable", where: "search", retry: true };
  if (status === 429) return { key: "wiki-error-busy", where: "search", retry: true };
  return { key: "wiki-error-server", where: "search", retry: true, ...hint };
}
