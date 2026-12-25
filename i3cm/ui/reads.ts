// Every request to the views of the kernel (/v1/aspects…). Each function builds path, parameters and
// body and hands the answer on; failures pass through as the frame's api throws them. Nothing is kept
// here: loops, caches and what is shown belong to the callers.
import type { Child } from "./links.ts";
import { nextMarker } from "./search.ts";

export type Api = (path: string, init?: RequestInit) => Promise<Response>;
export type View = { name: string; displayName?: string; builtin?: boolean; entry?: string };
/** A node as the kernel answers it. It is opaque: it goes back as it came. */
export type NodeOut = Child & { displayName?: string; count?: number; size?: number; pinned?: boolean; via?: string };
/** One page of a listing, and the marker of the next one; null at the end. */
export type Page = { nodes: NodeOut[]; next: string | null };

const enc = encodeURIComponent;
const route = (aspect: string, name: string) => `/v1/aspects/${enc(aspect)}/${name}`;
const pageOf = async (r: Response): Promise<Page> => ({ next: nextMarker(r.headers), nodes: await r.json() });

/** The views of the tenant, in the kernel's order. */
export const views = async (api: Api): Promise<View[]> => await (await api("/v1/aspects")).json();

/** The entry of a node; `name`: its name in paths, where known. */
export const entry = (api: Api, aspect: string, node: string, name?: string): Promise<NodeOut> =>
  api(`${route(aspect, "entry")}?node=${enc(node)}${name ? `&name=${enc(name)}` : ""}`).then((r) => r.json());

/** The nodes from the top of the view down to a node. */
export const path = (api: Api, aspect: string, node: string): Promise<NodeOut[]> =>
  api(`${route(aspect, "path")}?node=${enc(node)}`).then((r) => r.json());

/** The view file of a node; `at`: at a version. */
export const index = (api: Api, aspect: string, node: string, name?: string, at: number | null = null): Promise<string> =>
  api(`${route(aspect, "index")}?node=${enc(node)}${name ? `&name=${enc(name)}` : ""}${at != null ? `&at=${at}` : ""}`).then((r) => r.text());

/** One page of the children of a node. */
export const children = (api: Api, aspect: string, node: string, limit: number, after: string | null = null): Promise<Page> =>
  api(`${route(aspect, "children")}?node=${enc(node)}&limit=${limit}${after ? `&after=${enc(after)}` : ""}`).then(pageOf);

/** One page of the children of a node that hold words beginning with `q`. */
export function findChildren(api: Api, aspect: string, node: string, q: string, limit: number, after: string | null = null, signal?: AbortSignal): Promise<Page> {
  const p = new URLSearchParams({ node, q, prefix: "true", limit: String(limit) });
  if (after) p.set("after", after);
  return api(`${route(aspect, "children")}?${p}`, { signal }).then(pageOf);
}

/** A file, by the node that holds it and its own name. */
export const file = (api: Api, aspect: string, node: string, name: string): Promise<Response> =>
  api(`${route(aspect, "file")}?node=${enc(node)}&name=${enc(name)}`);

/** Per object id its chain of nodes in a view. */
export const locate = (api: Api, aspect: string, ids: string[]): Promise<Record<string, unknown>> =>
  api(route(aspect, "locate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).then((r) => r.json());
