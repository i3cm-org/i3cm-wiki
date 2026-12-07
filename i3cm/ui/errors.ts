// What the page shows for a failed request. Pure function of the error the frame's api throws.

export type Shown = {
  /** Text key of the module's .ftl files. */
  key: string;
  /**
   * bar: the error bar; inline: in place of the content; band: the version band; address: the
   * address is invalid (the start of the view with a notice); none: nothing of its own, because
   * the frame's api ends the session on 401 and shows the sign-in itself.
   */
  where: "bar" | "inline" | "band" | "address" | "none";
  retry: boolean;
  /** The server's hint, shown under the message. */
  hint?: string;
};

/** `during`: what failed: the node or its view, or the object at a version. */
export function describe(err: unknown, during: "node" | "version" = "node"): Shown {
  const e = err as { status?: number; hint?: string; name?: string; error_id?: string | null } | null;
  const status = typeof e?.status === "number" ? e.status : null;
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
