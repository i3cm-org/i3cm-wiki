// Entry of the module's browser code: the frame imports modules/wiki/wiki.js and shows the page
// template, which holds <wiki-viewer>. The viewer shows one node of a view as the kernel presents it
// to agents: the object view from the front matter, the rendered body, the children, and links that
// lead on. It reads with the reader's session and writes nothing.
import * as ui from "@i3cm/ui";
import { parseAddress, formatAddress, objectAddress, withoutSearch, PAGE_KEYS, type Address } from "./address.ts";
import { parseView, get, frontOf, needsOlder, type FrontMatter } from "./frontmatter.ts";
import { kindsOf, placed, classify, walk, type Child } from "./links.ts";
import { describe, lostMarker, type Shown } from "./errors.ts";
import { buildModel, defaultViews, typeInfo, showValue, type Entry, type TypeInfo, type ObjectModel } from "./object-view-model.ts";
import { searchPath, searches, nextMarker, hitsOf, countLine, notesOf, hitTarget, WAIT, type Hit, type Note } from "./search.ts";
import { childSearch, hasSearch } from "./child-search.ts";
import * as settings from "./settings.ts";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type T = (key: string, args?: Record<string, unknown>) => string;
type NodeOut = Child & { displayName?: string; count?: number; size?: number; pinned?: boolean; via?: string };

const { I3cmElement, el } = ui as unknown as {
  I3cmElement: typeof HTMLElement;
  el: (tag: string, attrs?: Record<string, unknown> | null, ...kids: unknown[]) => HTMLElement;
};
/** The frame's Markdown renderer, once @i3cm/ui exports it; until then the body is shown as text. */
const renderMarkdown = (ui as Record<string, unknown>).renderMarkdown as ((md: string, o: object) => DocumentFragment) | undefined;

/** The frame's renderer for descriptions of default views; without it they are shown as text. */
const renderDescription = (ui as Record<string, unknown>).renderDescription as ((md: string) => Node) | undefined;

/** The frame's address of an object, outside the wiki; null for what is no object id, or without the export. */
const appHref = (id: string): string | null => {
  try { return (ui as unknown as { objectHref?: (id: string) => string }).objectHref?.(id) ?? null; } catch { return null; }
};

/** Children: 1,000 per request, at most 5 requests. Links resolved in advance: the first 50. */
export const PAGE = 1000, MAX_PAGES = 5, AHEAD = 50;

// The frame may rebuild the page (and drop `a`, `n`, `v` from the address) when the hash changes:
// the address is read when this file loads and on every step through the history, before the frame
// reacts. With a frame that passes the address to the page, location.hash keeps it anyway.
const ours = (hash: string) => PAGE_KEYS.includes(new URLSearchParams(hash.slice(1)).get("p") ?? "");
let pending: string | null = typeof location !== "undefined" && ours(location.hash) ? location.hash : null;
const pageKey = (() => {
  const p = typeof location !== "undefined" ? new URLSearchParams(location.hash.slice(1)).get("p") : null;
  return p && PAGE_KEYS.includes(p) ? p : PAGE_KEYS[1];
})();
if (typeof window !== "undefined") {
  const keep = () => { pending = ours(location.hash) ? location.hash : null; };
  window.addEventListener("popstate", keep);
  window.addEventListener("hashchange", keep, true);
}

const enc = encodeURIComponent;
/** The name of a node or file in paths: the kernel's pathName, else the fallback name, else the name. */
const pathOf = (c: { pathName?: string; fallbackName?: string; name?: string }) => c.pathName ?? c.fallbackName ?? c.name;
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };
/** Markdown files larger than this are offered for download instead of being shown. */
export const TEXT_LIMIT = 1024 * 1024;

const CSS = `
wiki-viewer { display: block; padding: 12px 16px; max-width: 72rem; }
.wiki-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; }
.wiki-crumbs ol { display: flex; flex-wrap: wrap; gap: 4px; list-style: none; margin: 0; padding: 0; }
.wiki-crumbs li + li::before { content: "›"; margin-right: 4px; color: var(--colorNeutralForeground3, #707070); }
.wiki-alert { border-left: 4px solid var(--colorPaletteRedBorderActive, #c50f1f); padding: 6px 10px; margin: 8px 0; background: var(--colorNeutralBackground3, #f3f3f3); }
.wiki-band { border-left: 4px solid var(--colorBrandStroke1, #0f6cbd); padding: 6px 10px; margin: 8px 0; background: var(--colorNeutralBackground3, #f3f3f3); }
.wiki-object { border: 1px solid var(--colorNeutralStroke2, #e0e0e0); border-radius: 4px; margin: 8px 0; }
.wiki-object-head { display: flex; align-items: center; gap: 8px; padding-right: 10px; }
.wiki-object-head > button:first-child { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; width: 100%; text-align: left; padding: 6px 10px; background: none; border: 0; color: inherit; font: inherit; cursor: pointer; }
.wiki-object-title { font-weight: var(--fontWeightSemibold, 600); }
.wiki-frozen { font-weight: 600; }
.wiki-chip { padding: 0 6px; border-radius: 8px; background: var(--colorNeutralBackground3, #f0f0f0); font-size: smaller; }
.wiki-object-body { padding: 4px 10px 10px; }
.wiki-object table { border-collapse: collapse; }
.wiki-object th, .wiki-object td { text-align: left; vertical-align: top; padding: 2px 12px 2px 0; }
.wiki-object pre { margin: 0; white-space: pre-wrap; }
.wiki-muted { color: var(--colorNeutralForeground3, #707070); }
.wiki-dead { text-decoration: line-through; }
.wiki-name-ref { text-decoration: underline dotted; }
.wiki-children ul { padding-left: 1.2em; }
.wiki-search input { min-width: 16rem; font: inherit; }
.wiki-icon { display: inline-block; flex: none; width: 1em; height: 1em; align-self: center; background-color: currentColor; -webkit-mask: var(--wiki-icon) center / contain no-repeat; mask: var(--wiki-icon) center / contain no-repeat; }
.wiki-icon-none { background: none; }
.wiki-entry { display: inline-flex; gap: 6px; align-items: baseline; flex-basis: 100%; }
.wiki-summary { margin: 4px 0 8px; }
.wiki-summary dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; margin: 4px 0; }
.wiki-summary dd { margin: 0; }
.wiki-summary p { margin: 4px 0; }
.wiki-summary ul { margin: 0; padding-left: 1.2em; }
.wiki-hit-list { list-style: none; margin: 8px 0; padding: 0; }
.wiki-hit-list li { margin: 0 0 10px; }
.wiki-hit-head { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; }
.wiki-snippet { margin: 2px 0 0 calc(1em + 6px); }
.wiki-snippet mark { background: var(--colorPaletteYellowBackground2, #fef7b2); color: var(--colorNeutralForeground1, #242424); }
.wiki-source { white-space: pre-wrap; background: var(--colorNeutralBackground3, #f3f3f3); padding: 8px; }
`;

export class WikiViewer extends (I3cmElement as unknown as { new (): HTMLElement & { api: Api; t: T; lang: string } }) {
  #seq = 0;
  #started = false;
  #address: Address | null = null;
  #views: { name: string; displayName?: string; builtin?: boolean; entry?: string }[] | null = null;
  #keys: { open: string; aspect: string } | null = null;
  /** Type descriptions as the signed-in account sees them; dropped when the context changes. */
  #typeCache = new Map<string, Promise<TypeInfo>>();
  #api: unknown = undefined;
  #node: NodeOut | null = null;
  #crumbs: NodeOut[] = [];
  #crumbsFailed = false;
  #folders = new Map<string, Promise<NodeOut[]>>();
  /** Names in paths of nodes met in listings (the fallback name when names collide), by node. */
  #names = new Map<string, string>();
  /** The types that stand at the top of a view, by view; asked for when first needed. */
  #kinds = new Map<string, Set<string>>();
  #resolved = new WeakMap<Element, Promise<NodeOut | null>>();
  #parts = { style: null as HTMLElement | null, bar: null as HTMLElement | null, view: null as HTMLElement | null, crumbs: null as HTMLElement | null, alert: null as HTMLElement | null, main: null as HTMLElement | null };
  /** The address (without a search) whose node was last asked for; "" when none is. */
  #loaded = "";
  /** The search shown, null without one; its parts are made once and stay. */
  #search: { q: string; all: boolean } | null = null;
  #hits = { region: null as HTMLElement | null, notes: null as HTMLElement | null, count: null as HTMLElement | null, all: null as HTMLElement | null, list: null as HTMLElement | null, foot: null as HTMLElement | null };
  #input: HTMLInputElement | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  /** Counts requests of the search, and searches (first pages); an answer to an older one is dropped. */
  #asked = 0;
  #searched = 0;
  #abort: AbortController | null = null;
  #next: string | null = null;
  #listed = new Set<string>();
  /** The search among the children shown, kept as long as its field stands there. */
  #find: { stop: () => void } | null = null;

  /** Drops everything seen with the current sign-in. */
  #forget() {
    this.#keys = null; this.#views = null;
    this.#find?.stop();
    this.#typeCache.clear(); this.#folders.clear(); this.#names.clear(); this.#kinds.clear();
  }

  update() {
    // another api means another sign-in: nothing seen with the old one may show through
    if (this.#api !== this.api) {
      this.#api = this.api; this.#forget(); this.#dropHits();
      if (this.#started) return this.#again();
    }
    if (this.#started) return;
    this.#started = true;
    this.setAttribute("data-module", "wiki");
    this.#parts.style = el("style", {}, CSS);
    this.#parts.bar = el("div", { class: "wiki-bar" });
    this.#parts.alert = el("div", { role: "alert" });
    this.#parts.main = el("div", { class: "wiki-main" });
    this.#parts.view = el("div", { class: "wiki-view" });
    this.#parts.crumbs = el("div", { class: "wiki-crumbs-box" });
    // the form is made once and never moved, so that the field keeps focus and cursor
    this.#parts.bar.append(this.#parts.view, this.#searchForm(), this.#parts.crumbs);
    this.replaceChildren(this.#parts.style, this.#parts.bar, this.#parts.alert, this.#hitRegion(), this.#parts.main);
    // a frame that passes the address to the page tells about changes without rebuilding it
    this.addEventListener("context-change", () => this.#fromHash(location.hash));
    // a link to an address of this page changes the hash; read it before the frame does
    const onHash = () => {
      if (!this.isConnected) return window.removeEventListener("hashchange", onHash, true);
      if (!ours(location.hash)) return;
      const p = parseAddress(location.hash);
      if (p.ok && p.address && this.#address && formatAddress(pageKey, p.address) === formatAddress(pageKey, this.#address)) return;
      this.#fromHash(location.hash);
    };
    window.addEventListener("hashchange", onHash, true);
    // the address read before the frame rebuilt the page wins; the frame may have shortened it
    const given = new URLSearchParams(pending?.slice(1) ?? "");
    const early = pending && (given.has("a") || given.has("q")) ? pending : null;
    const hash = early ?? location.hash;
    pending = null;
    if (early && early !== location.hash) history.replaceState(null, "", early);
    this.#fromHash(hash);
  }

  /** After another sign-in: nothing shown stays, also not the node behind the hits; all is asked for anew. */
  #again() {
    this.#seq++;
    this.#loaded = ""; this.#crumbs = []; this.#crumbsFailed = false;
    this.#parts.main!.replaceChildren(); this.#parts.alert!.replaceChildren(); this.#parts.view!.replaceChildren(); this.#parts.crumbs!.replaceChildren();
    if (this.#search) { this.#ask(this.#search.q, this.#search.all); this.#viewsOnly(); }
    else if (this.#address) this.#load();
    else this.#start();
  }

  get #t(): T { return this.t ?? ((k: string) => k); }

  #fromHash(hash: string) {
    const p = parseAddress(hash);
    const back = this.#search !== null;
    if (!p.ok || !p.address) {
      this.#closeSearch();
      this.#address = null;
      return this.#start(p.ok ? undefined : "wiki-address-invalid");
    }
    this.#address = p.address;
    const node = formatAddress(pageKey, withoutSearch(p.address));
    if (p.address.q) {
      // the hits stand first; the node of the address is loaded when the search ends
      if (this.#loaded !== node) { this.#seq++; this.#loaded = ""; this.#crumbs = []; this.#crumbsFailed = false; }
      this.#input!.value = p.address.q;
      this.#ask(p.address.q, p.address.all === true);
      this.#viewsOnly();
      return;
    }
    this.#closeSearch();
    // back from the hits to the node they stood in for: it is still there
    if (back && this.#loaded === node) return;
    this.#load();
  }

  /** A step to another address: one entry in the history, without the frame rebuilding the page. */
  go(ad: Address) {
    if (this.#address && formatAddress(pageKey, ad) === formatAddress(pageKey, this.#address)) return;
    this.#closeSearch();
    history.pushState(null, "", formatAddress(pageKey, ad));
    this.#address = ad;
    this.#load();
  }

  // ---- views ---------------------------------------------------------------------------------
  async #me() {
    if (this.#keys) return this.#keys;
    try {
      const me = await (await this.api("/v1/me")).json();
      this.#keys = settings.keys(String(me?._tenant?.id ?? ""), String(me?.id ?? ""));
    } catch { this.#keys = settings.keys("", ""); }
    return this.#keys;
  }
  async #listViews() {
    if (!this.#views) {
      const api = this.api;
      const all = (await (await this.api("/v1/aspects")).json()) as { name: string; displayName?: string; builtin?: boolean; entry?: string }[];
      const views = [...all.filter((v) => !v.builtin), ...all.filter((v) => v.builtin)];
      // an answer to an earlier sign-in is not kept for the present one
      if (api !== this.api) return views;
      this.#views = views;
    }
    return this.#views;
  }
  /**
   * Where objects stand in a view: the kernel's answer, and the types that stand at its top. In doubt
   * the lasting address is right: it always shows the object, a view that does not hold it shows an
   * empty page. So this fails without the views, and without the types only the entry type counts.
   */
  async #locate(view: string, ids: string[]): Promise<{ chains: Record<string, unknown>; kinds: Set<string> | null }> {
    const [chains, views] = await Promise.all([
      this.api(`/v1/aspects/${enc(view)}/locate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).then((r) => r.json()),
      this.#listViews()]);
    const entry = views.find((v) => v.name === view)?.entry;
    if (!entry) return { chains, kinds: null };
    const known = this.#kinds.get(view);
    if (known) return { chains, kinds: known };
    // the types are asked for only when an object of another type stands alone
    const doubt = Object.values(chains ?? {}).some((c) => Array.isArray(c) && c.length === 1 && c[0]?.type && c[0].type !== entry);
    if (!doubt) return { chains, kinds: new Set([entry]) };
    const api = this.api;
    try {
      const kinds = kindsOf(entry, await (await api("/v1/types")).json());
      if (api === this.api) this.#kinds.set(view, kinds);
      return { chains, kinds };
    } catch { return { chains, kinds: new Set([entry]) }; }
  }
  /** The view to open without an address: the one remembered, else the first view of a module. */
  #pick(views: { name: string; builtin?: boolean }[], keys: { aspect: string }) {
    return settings.readAspect(keys.aspect, views.map((v) => v.name)) ?? views.find((v) => !v.builtin)?.name ?? views[0]?.name;
  }
  /** While hits stand in for a node not loaded yet: the choice of views, without writing the address. */
  async #viewsOnly() {
    const seq = this.#seq;
    try {
      const [views, keys] = await Promise.all([this.#listViews(), this.#me()]);
      if (seq === this.#seq && this.#search) this.#renderBar(this.#address?.a || this.#pick(views, keys));
    } catch { /* the hits have their own errors; the views are asked for again with the node */ }
  }
  /** Without an address: open a view. */
  async #start(notice?: string) {
    const seq = ++this.#seq;
    try {
      const [views, keys] = await Promise.all([this.#listViews(), this.#me()]);
      // a page left meanwhile must not write the address of another
      if (seq !== this.#seq || !this.isConnected) return;
      const pick = this.#pick(views, keys);
      if (!pick) { this.#parts.main!.replaceChildren(el("p", { class: "wiki-muted" }, this.#t("wiki-no-views"))); this.#renderBar(); return; }
      // a search begun meanwhile stays in the address
      this.#address = { a: pick, n: "", v: null, q: "", ...this.#searchPart() };
      history.replaceState(null, "", formatAddress(pageKey, this.#address));
      await this.#load(notice);
    } catch (e) { if (seq === this.#seq) this.#fail(e); }
  }

  #renderBar(chosen = this.#address?.a) {
    const t = this.#t;
    const views = this.#views ?? [];
    const select = el("select", { "aria-label": t("wiki-view"), onchange: (ev: Event) => {
      const a = (ev.target as HTMLSelectElement).value;
      if (this.#keys) settings.writeAspect(this.#keys.aspect, a);
      this.go({ a, n: "", v: null, q: "" });
    } }, views.map((v) => el("option", { value: v.name, ...(v.name === chosen ? { selected: true } : {}) }, v.displayName || v.name)));
    const crumbs = el("nav", { class: "wiki-crumbs", "aria-label": t("wiki-breadcrumbs") },
      el("ol", {}, this.#crumbs.map((c, i) => {
        const last = i === this.#crumbs.length - 1;
        return el("li", {}, last
          ? el("span", { "aria-current": "page" }, c.displayName || c.name || "")
          : this.#link(c.displayName || c.name || "", { a: this.#address!.a, n: c.node, v: null, q: "" }));
      })));
    this.#parts.view!.replaceChildren(el("label", {}, t("wiki-view"), " ", select));
    this.#parts.crumbs!.replaceChildren(this.#crumbsFailed ? this.#notLoaded() : crumbs);
  }

  #link(text: string, ad: Address) {
    return el("a", { href: formatAddress(pageKey, ad), onclick: (ev: MouseEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
      ev.preventDefault(); this.go(ad);
    } }, text);
  }

  // ---- loading a node --------------------------------------------------------------------------
  async #load(notice?: string) {
    let ad = withoutSearch(this.#address!);
    const seq = ++this.#seq;
    const t = this.#t;
    this.#loaded = formatAddress(pageKey, ad);
    this.#parts.alert!.replaceChildren();
    this.#folders.clear();
    this.#find?.stop();
    this.#parts.main!.replaceChildren(el("p", { class: "wiki-muted", role: "status" }, t("wiki-loading")));
    try {
      const q = (more = "") => `?node=${enc(ad.n)}${more}`;
      const known = this.#names.get(`${ad.a}\n${ad.n}`);
      const [views, entry, crumbs] = await Promise.all([
        this.#listViews().catch(() => []),
        this.api(`/v1/aspects/${enc(ad.a)}/entry${q(known ? `&name=${enc(known)}` : "")}`).then((r) => r.json()),
        this.api(`/v1/aspects/${enc(ad.a)}/path${q()}`).then((r) => r.json()).catch(() => null),
      ]);
      if (seq !== this.#seq || !this.isConnected) return;
      this.#views = views.length ? views : this.#views;
      const node: NodeOut = entry;
      this.#node = node;
      if (node.pinned === true && ad.v != null) {
        // a state of its own already: a version would be one of the object of today
        ad = { ...ad, v: null };
        this.#address = { ...this.#address!, v: null };
        this.#loaded = formatAddress(pageKey, ad);
        history.replaceState(null, "", formatAddress(pageKey, this.#address));
      }
      this.#crumbs = Array.isArray(crumbs) ? crumbs : [];
      this.#crumbsFailed = crumbs === null;
      this.#renderBar();
      if (notice) this.#bar({ key: notice, where: "bar", retry: false });
      // only an object has a page of its own; for the root and folders the kernel would make up a
      // heading, so they show their children (the root its child `_index`)
      const own = pathOf(node);
      const name = own ? `&name=${enc(own)}` : "";
      const at = ad.v != null ? `&at=${ad.v}` : "";
      const [md, kids] = await Promise.all([
        node.id ? this.api(`/v1/aspects/${enc(ad.a)}/index${q(name + at)}`).then((r) => r.text()).catch((e) => (e?.status === 404 ? null : Promise.reject(e))) : Promise.resolve(null),
        this.#children(ad.n).catch(() => { this.#folders.delete(ad.n); return null; }),
      ]);
      if (seq !== this.#seq) return;
      await this.#show(seq, md, kids);
    } catch (e) { if (seq === this.#seq) this.#fail(e); }
  }

  /** The children of a node, paged; kept per folder while this node is shown. */
  #children(node: string): Promise<NodeOut[] & { truncated?: boolean }> {
    let p = this.#folders.get(node);
    if (!p) {
      const a = this.#address!.a;
      p = (async () => {
        const out: NodeOut[] & { truncated?: boolean } = [];
        let next = "";
        for (let i = 0; i < MAX_PAGES; i++) {
          const r = await this.api(`/v1/aspects/${enc(a)}/children?node=${enc(node)}&limit=${PAGE}${next}`);
          // the kernel leaves out what may not be read after it has cut the page, so a page may be short
          // or empty and not the last: only the marker tells
          const then = nextMarker(r.headers), page = (await r.json()) as NodeOut[];
          const seen = new Set(out.map((c) => `${c.node}\n${c.file ? pathOf(c) : ""}`));
          const fresh = page.filter((c) => !seen.has(`${c.node}\n${c.file ? pathOf(c) : ""}`));
          for (const c of fresh) if (!c.file) this.#names.set(`${a}\n${c.node}`, pathOf(c) ?? "");
          out.push(...fresh);
          if (!then) return out;
          const go = `&after=${enc(then)}`;
          // a marker that comes back, or a page that only repeats what is there, leads nowhere
          if (go === next || (page.length && !fresh.length)) break;
          next = go;
        }
        out.truncated = true;
        return out;
      })();
      this.#folders.set(node, p);
    }
    return p;
  }

  /** A part that failed, with a way to try again. */
  #notLoaded() {
    const t = this.#t;
    return el("span", { class: "wiki-muted" }, t("wiki-part-failed"), " ",
      el("button", { type: "button", onclick: () => this.#load() }, t("wiki-reload")));
  }

  async #show(seq: number, md: string | null, kidsOrNull: (NodeOut[] & { truncated?: boolean }) | null) {
    const kids = kidsOrNull ?? [];
    const t = this.#t, ad = withoutSearch(this.#address!), node = this.#node!;
    const out: Node[] = [];
    const heading = el("h2", { tabindex: "-1" }, node.displayName || node.name || ad.a);
    out.push(heading);
    // the start page of a view: its root, or the child `_index` rendered in its place
    let view = md != null ? parseView(md) : null;
    if (!view && !ad.n) {
      const idx = kids.find((k) => pathOf(k) === "_index" && !k.file);
      if (idx) {
        const text = await this.api(`/v1/aspects/${enc(ad.a)}/index?node=${enc(idx.node)}&name=${enc(pathOf(idx) ?? "_index")}`).then((r) => r.text()).catch(() => null);
        if (seq !== this.#seq) return;
        view = text != null ? parseView(text) : null;
      }
    }
    // a version: the whole older state if the kernel served it, else its attributes with the body current
    let front = view?.front ?? null, bodyCurrent = false;
    if (ad.v != null && front) {
      if (needsOlder(front, ad.v)) {
        bodyCurrent = true;
        try {
          const id = String(get(front, "_id") ?? "");
          const obj = await (await this.api(`/v1/objects/${enc(id)}?at=${ad.v}`)).json();
          if (seq !== this.#seq) return;
          front = frontOf(obj, front, ad.v);
        } catch (e) {
          if (seq !== this.#seq) return;
          const s = describe(e, "version");
          if (s.where !== "band") return this.#fail(e);
          out.push(el("div", { class: "wiki-band", role: "status" }, t(s.key), " ", this.#link(t("wiki-version-current"), { ...ad, v: null })));
          front = view?.front ?? null;
          bodyCurrent = false;
        }
      }
      if (front && get(front, "_version") === ad.v) out.push(this.#band(ad, bodyCurrent));
    }
    // below a frozen object: the node in its state then, of which the kernel tells nothing of today
    const pinned = node.pinned === true;
    if (pinned) out.push(this.#pinnedBand(seq, node));
    if (front) out.push(await this.#objectView(seq, front, node, ad.v == null && !pinned));
    if (seq !== this.#seq) return;
    if (view) out.push(this.#body(view.body, view.source));
    const texts = this.#texts(kids);
    if (texts) out.push(texts);
    // shortened before the first entry that may be read: the list says so, and its search goes on
    if (kids.length || kids.truncated) out.push(this.#childList(kids));
    if (!kidsOrNull) out.push(el("p", {}, this.#notLoaded()));
    else if (!view && !kids.length && !kids.truncated) out.push(el("p", { class: "wiki-muted" }, t("wiki-empty")));
    if (!this.isConnected) return;
    this.#parts.main!.replaceChildren(...out);
    // who is typing a search stays in the field
    if (!this.#search && document.activeElement !== this.#input) heading.focus();
    this.#resolveAhead(seq);
  }

  #band(ad: Address, bodyCurrent: boolean) {
    const t = this.#t;
    return el("div", { class: "wiki-band", role: "status" },
      t("wiki-version-band", { version: ad.v }), bodyCurrent ? ` — ${t("wiki-version-body-current")}` : "",
      ` — ${t("wiki-version-links-current")} — `, this.#link(t("wiki-version-current"), { ...ad, v: null }));
  }

  #pinnedBand(seq: number, node: NodeOut) {
    const t = this.#t, by = this.#crumbs.find((c) => !!c.id && c.id === node.via);
    const name = by?.displayName || by?.name;
    // the way to today stands outside the status: when it changes, the band is not announced again
    return el("div", { class: "wiki-band" },
      el("span", { role: "status" }, name ? t("wiki-pinned-band", { name }) : t("wiki-pinned-band-unnamed")),
      node.id ? this.#today(seq, node.id) : null);
  }

  /** The link to the current state; a text takes its place when the kernel answers that it cannot be read. */
  #today(seq: number, id: string) {
    const t = this.#t, link = this.#link(t("wiki-pinned-current"), { a: "_id", n: `o:${id}`, v: null, q: "" });
    const way = el("span", {}, " — ", link);
    this.api(`/v1/objects/${enc(id)}`).catch((e) => {
      if (seq !== this.#seq || !this.isConnected) return;
      const { where } = describe(e);
      if (where === "none") return this.#forget();
      // any other failure tells nothing about the object
      if (where !== "inline") return;
      const text = el("span", { tabindex: "-1" }, t("wiki-pinned-unavailable"));
      const focused = document.activeElement === link;
      way.replaceChildren(" — ", text);
      if (focused) text.focus();
    });
    return way;
  }

  // ---- object view ------------------------------------------------------------------------------
  async #objectView(seq: number, front: FrontMatter, node: NodeOut, current: boolean) {
    const t = this.#t;
    const types = get(front, "_type");
    const list = Array.isArray(types) ? types.filter((x): x is string => typeof x === "string") : [];
    const room = get(front, "_room"), oid = get(front, "_id");
    const now = current && typeof oid === "string" && oid ? `/v1/objects/${enc(oid)}` : null;
    const [infos, roomName, views, frozen] = await Promise.all([
      Promise.all(list.map((ty) => this.#type(ty))),
      typeof room === "string" ? this.#roomName(room) : Promise.resolve(null),
      // only of the current state; when they cannot be had, the line below shows the same object
      now ? this.api(`${now}/default-views`).then((r) => r.json()).then((x) => defaultViews(x, list)).catch(() => null) : null,
      // neither the front matter nor the default views tell; the mark only explains, so a failure is silent
      now ? this.api(now).then((r) => r.json()).then((x) => x?.frozen === true).catch(() => false) : false,
    ]);
    const m = buildModel(front, node, infos, roomName === false ? null : roomName);
    if (roomName === false) m.roomLabel = t("wiki-part-failed");
    const keys = await this.#me();
    const open = settings.readOpen(keys.open);
    const id = `wiki-object-${seq}`;
    const body = el("div", { class: "wiki-object-body", id, ...(open ? {} : { hidden: true }) }, this.#summaries(views?.entries ?? []), this.#objectDetails(m, node.pinned === true));
    // the state as text too: "object view, folded" or "object view, open"
    const state = el("span", { class: "wiki-muted" }, `${t("wiki-object-view")}, ${t(open ? "wiki-open" : "wiki-folded")}`);
    const toggle = el("button", { type: "button", "aria-expanded": String(open), "aria-controls": id, onclick: () => {
      const now = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(now));
      body.hidden = !now;
      state.textContent = `${t("wiki-object-view")}, ${t(now ? "wiki-open" : "wiki-folded")}`;
      settings.writeOpen(keys.open, now);
    } },
    ...(views
      ? views.entries.map((e) => el("span", { class: "wiki-entry" }, this.#entryLine(e, el("span", { class: "wiki-object-title" }, e.name))))
      : [el("span", { class: "wiki-object-title" }, m.title)]),
    ...(views?.rest ?? m.types).map((ty) => el("span", { class: "wiki-chip" }, ty)),
    m.roomLabel ? el("span", { class: "wiki-muted" }, `${t("wiki-room")}: ${m.roomLabel}`) : null,
    m.version != null ? el("span", { class: "wiki-muted" }, `${t("wiki-version")} ${m.version}`) : null,
    frozen ? el("span", { class: "wiki-frozen" }, t("wiki-frozen")) : null,
    state);
    // the list of versions belongs to the object of today
    const versions = m.id && m.version != null && !node.pinned
      ? el("button", { type: "button", class: "wiki-versions-button", onclick: () => this.#versions(m.id!) }, t("wiki-versions")) : null;
    return el("section", { class: "wiki-object", "aria-label": t("wiki-object-view") },
      el("div", { class: "wiki-object-head" }, toggle, versions), el("div", { class: "wiki-versions" }), body);
  }

  /** Icon, name and type of a default view: a line of the object view, the head of a hit. */
  #entryLine(e: { icon: string | null; type: string; name: string }, name: HTMLElement) {
    // the file only gives the shape of the icon: it is a mask, never content of the page
    const icon = el("span", { class: e.icon ? "wiki-icon" : "wiki-icon wiki-icon-none", "aria-hidden": "true" });
    if (e.icon) icon.style?.setProperty("--wiki-icon", `url("${e.icon}")`);
    return [icon, e.name ? name : null, e.type ? el("span", { class: "wiki-chip" }, e.type) : null];
  }

  /** Per default view its description, its fields and the views of the application it names. */
  #summaries(entries: Entry[]) {
    const t = this.#t;
    return entries.filter((e) => e.description || e.fields.length || e.views.length).map((e) => {
      let text: Node | string = e.description;
      if (text && renderDescription) try { text = renderDescription(e.description); } catch { text = e.description; }
      return el("div", { class: "wiki-summary" },
        entries.length > 1 ? el("p", { class: "wiki-muted" }, e.type) : null,
        text ? el("div", { class: "wiki-description" }, text) : null,
        e.fields.length ? el("dl", {}, e.fields.flatMap((f) => [el("dt", {}, f.label), el("dd", {}, f.value)])) : null,
        // the frame's own addresses: these links leave the wiki
        e.views.length ? el("p", {}, t("wiki-open-in-app")) : null,
        e.views.length ? el("ul", {}, e.views.map((v) => el("li", {}, el("a", { href: v.href }, v.label)))) : null);
    });
  }

  #objectDetails(m: ObjectModel, pinned: boolean) {
    const t = this.#t, lang = this.lang || "en";
    const href = m.id && !pinned ? appHref(m.id) : null;
    const yesNo: [string, string] = [t("wiki-yes"), t("wiki-no")];
    const rows = m.attributes.map((r) => el("tr", {}, el("th", { scope: "row" }, r.label),
      el("td", {}, r.kind === "object" ? el("pre", {}, showValue(r, lang, yesNo)) : showValue(r, lang, yesNo))));
    const parts: Node[] = [];
    if (m.id) parts.push(el("p", {}, `${t("wiki-id")}: `,
      // below a frozen object only the band leads to the object of today
      pinned ? el("code", {}, m.id) : el("a", { href: objectAddress(pageKey, m.id), onclick: (ev: MouseEvent) => {
        if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
        ev.preventDefault(); this.go({ a: "_id", n: `o:${m.id!.toLowerCase()}`, v: null, q: "" });
      } }, el("code", {}, m.id)), " ",
      el("button", { type: "button", onclick: () => navigator.clipboard?.writeText(m.id!).catch(() => {}) }, t("wiki-copy")),
      // the frame's own address: this link leaves the wiki, so no click is caught
      href ? [" ", el("a", { href }, t("wiki-open-object"))] : null));
    if (rows.length) parts.push(el("table", {}, el("tbody", {}, rows)));
    if (m.bad.length) parts.push(el("div", {}, el("p", { class: "wiki-muted" }, t("wiki-line-unreadable")), el("pre", {}, m.bad.join("\n"))));
    if (m.system.length) parts.push(el("details", {}, el("summary", {}, t("wiki-system")),
      el("table", {}, el("tbody", {}, m.system.map((r) => el("tr", {}, el("th", { scope: "row" }, r.key), el("td", {}, showValue(r, this.lang || "en", yesNo))))))));
    return parts;
  }

  #type(name: string): Promise<TypeInfo> {
    let p = this.#typeCache.get(name);
    if (!p) {
      p = this.api(`/v1/types/${enc(name)}`).then((r) => r.json()).then(typeInfo)
        .catch(() => { this.#typeCache.delete(name); return new Map() as TypeInfo; });
      this.#typeCache.set(name, p);
    }
    return p;
  }
  /** The room's name; null when it has none or may not be read (the short id stands then), false when it failed. */
  async #roomName(id: string): Promise<string | null | false> {
    try {
      const path = await (await this.api(`/v1/rooms/${enc(id)}/path`)).json();
      const last = Array.isArray(path) ? path[path.length - 1] : null;
      return typeof last === "string" ? last : (last?.name ?? last?.displayName ?? null);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      return status === 403 || status === 404 ? null : false;
    }
  }

  /** The versions of the object, from the frame's version list; a chosen version sets `v`. */
  #versions(id: string) {
    const host = this.querySelector(".wiki-versions");
    if (!host || !customElements.get("base-version-history")) return;
    host.querySelector("base-version-history")?.remove();
    const h = document.createElement("base-version-history") as HTMLElement & Record<string, unknown>;
    h.addEventListener("version-open", (ev: Event) => {
      const v = Number((ev as CustomEvent).detail?.version);
      if (Number.isInteger(v) && v > 0) this.go({ ...withoutSearch(this.#address!), v });
    });
    Object.assign(h, { api: this.api, t: this.#t, lang: this.lang, selectOnly: true });
    host.append(h);
    h.objectId = id;
  }

  // ---- body and links -----------------------------------------------------------------------------
  /** Markdown as the page shows it, with its links taken over by the viewer. */
  #markdown(md: string) {
    const t = this.#t;
    const content = el("div", { class: "md wiki-body" });
    let rendered: Node | null = null;
    // a renderer that cannot run here (no sanitizer) leaves the text as text, never as unchecked HTML
    if (renderMarkdown) try { rendered = renderMarkdown(md, { wiki: true, t }); } catch { rendered = null; }
    if (rendered) {
      // images in pages come later; until then an image is its text. Replaced before the result enters
      // an element of the page: from then on the browser asks for the file
      for (const img of [...(rendered as DocumentFragment).querySelectorAll("img")]) {
        const alt = img.getAttribute("alt") || decodeSafe((img.getAttribute("src") ?? "").split(/[?#]/)[0].split("/").pop() ?? "");
        img.replaceWith(alt);
      }
      content.append(rendered);
    } else content.append(el("pre", { class: "wiki-source" }, md));
    content.addEventListener("click", (ev) => {
      const a = (ev.target as Element).closest?.("a[href^='#link:'], a[data-link][href]");
      if (!a) return;
      const m = ev as MouseEvent;
      // a resolved link opened in a new tab or copied keeps its own address
      if (a.hasAttribute("data-link") && (m.ctrlKey || m.metaKey || m.shiftKey || m.button !== 0)) return;
      ev.preventDefault();
      this.#follow(a);
    });
    return content;
  }

  #body(md: string, source: string) {
    const t = this.#t;
    const content = this.#markdown(md);
    const src = el("pre", { class: "wiki-source", hidden: true }, source);
    const btn = el("button", { type: "button", "aria-expanded": "false", onclick: () => {
      src.hidden = !src.hidden; btn.setAttribute("aria-expanded", String(!src.hidden));
    } }, t("wiki-source"));
    return el("article", {}, content, el("p", {}, btn), src);
  }

  #target(a: Element) {
    const raw = a.getAttribute("data-link") ?? (a.getAttribute("href") ?? "").slice("#link:".length);
    try { return decodeURIComponent(raw); } catch { return ""; }
  }

  /** Resolves a path link; null when it leads nowhere. Kept per link while the node is shown. */
  #resolve(a: Element): Promise<NodeOut | null> {
    let p = this.#resolved.get(a);
    if (!p) {
      const c = classify(this.#target(a));
      if (c.kind !== "path") return Promise.resolve(null);
      // a link in a Markdown file of the node starts at the node that holds the file
      const inFile = !!(a as Element).closest?.(".wiki-text");
      const parent = this.#crumbs.length > 1 ? this.#crumbs[this.#crumbs.length - 2].node : "";
      const start = c.from === "root" ? "" : inFile ? (this.#address?.n ?? "") : parent;
      const self = !inFile && this.#node && this.#address?.n ? { node: this.#address.n, name: pathOf(this.#node) ?? "" } : undefined;
      p = walk(start, c.segments, (n) => this.#children(n), c.from === "parent" ? self : undefined, c.md)
        .then((x) => x as NodeOut | null).catch(() => null);
      this.#resolved.set(a, p);
    }
    return p;
  }

  /** Resolves up to AHEAD path links of one rendered text in advance (the body, or one Markdown file). */
  #resolveAhead(seq: number, text?: Element) {
    const scope = text ?? this.querySelector(".wiki-body");
    if (!scope) return;
    const links = [...scope.querySelectorAll("a[href^='#link:']")]
      .filter((a) => classify(this.#target(a)).kind === "path").slice(0, AHEAD);
    for (const a of links) this.#resolve(a).then((hit) => { if (seq === this.#seq) this.#mark(a, hit); });
  }

  #mark(a: Element, hit: NodeOut | null) {
    const t = this.#t;
    if (hit) {
      // the address of the target, for a new tab, the middle button and copying
      if (!hit.file) {
        a.setAttribute("data-link", (a.getAttribute("href") ?? "").slice("#link:".length));
        a.setAttribute("href", formatAddress(pageKey, { a: this.#address!.a, n: hit.node, v: null, q: "" }));
      }
      return;
    }
    const c = classify(this.#target(a));
    if (c.kind === "path" && c.bare) {
      a.classList.add("wiki-name-ref");
      a.setAttribute("title", t("wiki-name-ref"));
      return;
    }
    // a link that leads nowhere is no link: without href it can be neither followed nor focused
    a.setAttribute("data-link", (a.getAttribute("href") ?? "").slice("#link:".length));
    a.removeAttribute("href");
    a.classList.add("wiki-dead");
    if (!a.querySelector(".wiki-dead-note")) a.append(el("span", { class: "wiki-dead-note" }, ` (${t("wiki-not-found-short")})`));
  }

  async #follow(a: Element) {
    const ad = this.#address!, seq = this.#seq;
    const c = classify(this.#target(a));
    if (c.kind === "dead") return this.#mark(a, null);
    if (c.kind === "id") {
      try {
        const { chains, kinds } = await this.#locate(ad.a, [c.id]);
        if (seq !== this.#seq) return;
        const node = placed(chains?.[c.id], kinds);
        if (node) return this.go({ a: ad.a, n: node, v: null, q: "" });
      } catch { /* the view `_id` below */ }
      if (seq !== this.#seq) return;
      return this.go({ a: "_id", n: `o:${c.id}`, v: null, q: "" });
    }
    const hit = await this.#resolve(a);
    if (seq !== this.#seq) return;
    if (!hit) {
      this.#mark(a, null);
      if (!c.bare) this.#bar({ key: "wiki-target-not-found", where: "bar", retry: false });
      return;
    }
    if (hit.file) return this.#download(hit);
    this.go({ a: ad.a, n: hit.node, v: null, q: "" });
  }

  /**
   * Markdown files of the node, rendered below its body: the first open, any further ones folded
   * and fetched when opened. They are fetched like every other file, only as text.
   */
  #texts(kids: NodeOut[]) {
    const md = kids.filter((k) => k.file && /\.md$/i.test(pathOf(k) ?? ""));
    if (!md.length) return null;
    const seq = this.#seq;
    const fill = (host: HTMLElement, k: NodeOut) => {
      host.replaceChildren(el("p", { class: "wiki-muted", role: "status" }, this.#t("wiki-loading")));
      if ((k.size ?? 0) > TEXT_LIMIT) { host.replaceChildren(this.#tooLarge(k)); return; }
      this.#fileText(k).then(
        (text) => {
          if (seq !== this.#seq) return;
          if (new Blob([text]).size > TEXT_LIMIT) return host.replaceChildren(this.#tooLarge(k));
          const shown = this.#markdown(text);
          host.replaceChildren(shown); this.#resolveAhead(seq, shown);
        },
        () => { if (seq === this.#seq) host.replaceChildren(this.#notLoadedText(host, k, fill)); });
    };
    const parts = md.map((k, i) => {
      const host = el("div");
      const title = k.displayName || k.pathName || k.name || "";
      if (i === 0) { fill(host, k); return el("section", { class: "wiki-text" }, el("h3", {}, title), host); }
      let loaded = false;
      const d = el("details", { class: "wiki-text" }, el("summary", {}, title), host) as HTMLDetailsElement;
      d.addEventListener("toggle", () => { if (d.open && !loaded) { loaded = true; fill(host, k); } });
      return d;
    });
    return el("div", { class: "wiki-texts" }, parts);
  }
  #tooLarge(k: NodeOut) {
    const t = this.#t;
    return el("p", { class: "wiki-muted" }, t("wiki-too-large"), " ",
      el("button", { type: "button", onclick: () => this.#download(k) }, t("wiki-download")));
  }
  #notLoadedText(host: HTMLElement, k: NodeOut, fill: (h: HTMLElement, k: NodeOut) => void) {
    const t = this.#t;
    return el("span", { class: "wiki-muted" }, t("wiki-part-failed"), " ",
      el("button", { type: "button", onclick: () => fill(host, k) }, t("wiki-reload")));
  }
  async #fileText(k: NodeOut): Promise<string> {
    const r = await this.api(`/v1/aspects/${enc(this.#address!.a)}/file?node=${enc(k.node)}&name=${enc(pathOf(k) ?? "")}`);
    return r.text();
  }

  // ---- files ---------------------------------------------------------------------------------
  /** A file is fetched by script and offered as a download, never opened as a page. */
  async #download(node: NodeOut) {
    const ad = this.#address!;
    try {
      // a file is listed with the node that holds it and its own name
      const r = await this.api(`/v1/aspects/${enc(ad.a)}/file?node=${enc(node.node)}&name=${enc(pathOf(node) ?? "")}`);
      // never shown by the browser itself: the bytes as a download only
      const url = URL.createObjectURL(new Blob([await r.blob()], { type: "application/octet-stream" }));
      const link = el("a", { href: url, download: pathOf(node) || "file" });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      const s = describe(e);
      if (s.where === "none") return this.#forget();
      this.#bar(s.where === "bar" ? s : { key: "wiki-target-not-found", where: "bar", retry: false });
    }
  }

  // ---- children ------------------------------------------------------------------------------------
  #childList(kids: NodeOut[] & { truncated?: boolean }) {
    const t = this.#t, { a, n } = this.#address!;
    // at the root `_index` is the start page
    const shown = (k: NodeOut) => pathOf(k) !== "_index" || !!n;
    const item = (k: NodeOut) => el("li", {},
      k.file
        ? el("button", { type: "button", onclick: () => this.#download(k) }, k.displayName || k.name || "")
        : this.#link(k.displayName || k.name || "", { a, n: k.node, v: null, q: "" }),
      k.type ? el("span", { class: "wiki-muted" }, ` (${k.type})`) : null);
    const entries = kids.filter(shown);
    const list = el("div", {}, el("ul", {}, entries.map(item)), kids.truncated ? el("p", { class: "wiki-muted" }, t("wiki-truncated")) : null);
    this.#find?.stop();
    const find = hasSearch(entries, kids.truncated)
      ? childSearch({ api: this.api, t, aspect: a, node: n, list, item, signedOut: () => this.#forget(),
        // finds carry no `pathName`: the start page is told by its name
        shown: (k) => !!n || k.name !== "_index" })
      : null;
    this.#find = find;
    return el("section", { class: "wiki-children", "aria-label": t("wiki-children") },
      el("h3", {}, t("wiki-children")), find ? find.element : list);
  }

  // ---- search -----------------------------------------------------------------------------------
  #searchForm() {
    const t = this.#t;
    this.#input = el("input", { type: "search", name: "q", maxlength: "1024", autocomplete: "off",
      oninput: () => this.#typed(), onkeydown: (ev: KeyboardEvent) => this.#key(ev) }) as HTMLInputElement;
    return el("form", { class: "wiki-search", role: "search", "aria-label": t("wiki-search"), onsubmit: (ev: Event) => {
      ev.preventDefault();
      const q = this.#input!.value;
      if (searches(q, false)) this.#begin(q);
    } }, el("label", {}, t("wiki-search"), " ", this.#input));
  }
  #hitRegion() {
    const h = this.#hits;
    h.notes = el("ul", { class: "wiki-hit-notes wiki-muted", hidden: true });
    h.count = el("p", { class: "wiki-hit-count", role: "status" });
    h.all = el("div");
    h.list = el("ul", { class: "wiki-hit-list", "aria-label": this.#t("wiki-search-hits") });
    h.foot = el("div");
    h.region = el("div", { class: "wiki-hits", hidden: true }, h.notes, h.count, h.all, h.list, h.foot);
    return h.region;
  }
  /** The search as part of an address. */
  #searchPart(): Pick<Address, "q" | "all"> | null {
    return this.#search && { q: this.#search.q, ...(this.#search.all ? { all: true as const } : {}) };
  }

  #typed() {
    this.#stopTimer();
    const q = this.#input!.value;
    if (!q.trim()) return this.#endSearch();
    if (searches(q, true) && q.trim() !== this.#search?.q) this.#timer = setTimeout(() => this.#begin(q), WAIT);
  }
  #key(ev: KeyboardEvent) {
    if (ev.key !== "Escape" || ev.isComposing) return;
    ev.preventDefault();
    if (!this.#input!.value) return this.#input!.blur();
    this.#input!.value = "";
    this.#endSearch();
  }
  #stopTimer() { if (this.#timer != null) clearTimeout(this.#timer); this.#timer = null; }

  /**
   * Searches and writes the address: one entry in the history per search, however much is typed, so
   * that Back returns to the node the search was started at.
   */
  #begin(text: string, all = text.trim() === this.#search?.q && this.#search.all) {
    const q = text.trim(), had = !!this.#address?.q;
    this.#address = { ...(this.#address ? withoutSearch(this.#address) : { a: "", n: "", v: null }), q, ...(all ? { all: true as const } : {}) };
    const hash = formatAddress(pageKey, this.#address);
    if (had) history.replaceState(null, "", hash); else history.pushState(null, "", hash);
    this.#ask(q, all);
  }
  /** The first page of a search; the hits shown stay until its answer is there. */
  #ask(q: string, all: boolean) {
    this.#stopTimer();
    this.#search = { q, all };
    this.#searched++;
    this.#next = null;
    this.#parts.main!.hidden = true;
    this.#hits.region!.hidden = false;
    this.#hits.all!.replaceChildren();
    this.#hits.foot!.replaceChildren();
    return this.#page();
  }
  /** Asks for the first page, or for the one after the marker. */
  async #page() {
    const search = this.#search!, after = this.#next, h = this.#hits, t = this.#t;
    this.#abort?.abort();
    const ctl = this.#abort = new AbortController();
    const asked = ++this.#asked;
    h.region!.setAttribute("aria-busy", "true");
    let body: unknown, next: string | null;
    try {
      const r = await this.api(searchPath(search.q, search.all, after), { signal: ctl.signal });
      next = nextMarker(r.headers);
      body = await r.json();
    } catch (e) {
      // the frame's api reports a request given up like a lost connection
      if (asked !== this.#asked || ctl.signal.aborted) return;
      h.region!.setAttribute("aria-busy", "false");
      const s = describe(e, "search");
      if (s.where === "none") { this.#forget(); this.#dropHits(); return; }
      if (!after) this.#clearHits();
      const again = s.retry && (!after || lostMarker(e));
      h.foot!.replaceChildren(
        el("div", { class: "wiki-alert", role: "alert" }, s.text ?? t(s.key), s.hint ? el("div", { class: "wiki-muted" }, s.hint) : null),
        again ? el("button", { type: "button", onclick: () => { this.#input!.focus(); this.#ask(search.q, search.all); } }, t("wiki-search-again")) : after ? this.#moreButton() : "");
      return;
    }
    if (asked !== this.#asked) return;
    h.region!.setAttribute("aria-busy", "false");
    if (!after) this.#clearHits();
    const found = hitsOf(body);
    // between two pages objects may move: one listed already is not listed again
    const fresh = found.filter((x) => !this.#listed.has(x.id) && this.#listed.add(x.id));
    this.#next = found.length ? next : null;
    const note = (n: Note) => ("text" in n ? n.text : t(n.key, n.args));
    const notes = notesOf(body);
    h.notes!.replaceChildren(...notes.map((n) => el("li", {}, note(n))));
    h.notes!.hidden = !notes.length;
    const count = note(countLine(body, search.q, this.#listed.size));
    h.count!.replaceChildren(search.all ? t("wiki-search-in-all", { count }) : count);
    if (!this.#listed.size && !search.all) h.all!.replaceChildren(
      el("p", { class: "wiki-muted" }, t("wiki-search-only-views"), " ",
        el("button", { type: "button", onclick: () => { this.#input!.focus(); this.#input!.value = search.q; this.#begin(search.q, true); } }, t("wiki-search-all"))));
    const links = this.#listHits(fresh);
    h.foot!.replaceChildren(this.#next ? this.#moreButton() : "");
    if (after) (links[0] ?? h.foot!.querySelector("button") ?? this.#input!).focus();
  }
  #moreButton() { return el("button", { type: "button", onclick: () => this.#page() }, this.#t("wiki-search-more")); }

  /** Adds hits to the list. Each leads to its lasting address, and to its node in the view shown once that is known. */
  #listHits(hits: Hit[]): HTMLElement[] {
    const t = this.#t, view = this.#address?.a ?? "";
    const links = hits.map((x) => {
      const a = el("a", { class: "wiki-object-title" }, x.name);
      this.#lead(a, hitTarget(x.id, "", null));
      this.#hits.list!.append(el("li", {},
        el("div", { class: "wiki-hit-head" }, this.#entryLine(x, a)),
        x.snippet.length ? el("p", { class: "wiki-snippet" }, x.snippet.map((p) => (p.mark ? el("mark", {}, p.text) : p.text))) : null,
        x.truncated ? el("p", { class: "wiki-snippet wiki-muted" }, t("wiki-search-truncated")) : null));
      return a;
    });
    if (hits.length && view && view !== "_id") {
      const searched = this.#searched;
      this.#locate(view, hits.map((x) => x.id))
        .then(({ chains, kinds }) => { if (searched === this.#searched) hits.forEach((x, i) => this.#lead(links[i], hitTarget(x.id, view, chains, kinds, x.types))); })
        .catch(() => { /* the lasting address stays */ });
    }
    return links;
  }
  #lead(a: HTMLElement, ad: Address) {
    a.setAttribute("href", formatAddress(pageKey, ad));
    a.onclick = (ev: MouseEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
      ev.preventDefault(); this.go(ad);
    };
  }

  #clearHits() {
    const h = this.#hits;
    this.#listed.clear();
    this.#next = null;
    for (const part of [h.notes, h.count, h.all, h.list, h.foot]) part?.replaceChildren();
    if (h.notes) h.notes.hidden = true;
  }
  /** Gives up what is asked for and empties the list. */
  #dropHits() {
    this.#stopTimer();
    this.#abort?.abort();
    this.#abort = null;
    this.#asked++; this.#searched++;
    this.#clearHits();
    this.#hits.region?.setAttribute("aria-busy", "false");
  }
  /** Ends a search on the page: the node stands in its place again. The address is the caller's. */
  #closeSearch() {
    this.#dropHits();
    this.#search = null;
    if (this.#input) this.#input.value = "";
    if (this.#hits.region) this.#hits.region.hidden = true;
    if (this.#parts.main) this.#parts.main.hidden = false;
  }
  /** The field was emptied: back to the node of the address, which is loaded if it was not yet. */
  #endSearch() {
    const ad = this.#address, active = this.#search !== null;
    this.#closeSearch();
    if (!active) return;
    this.#address = ad?.a ? withoutSearch(ad) : null;
    const hash = formatAddress(pageKey, this.#address);
    history.replaceState(null, "", hash);
    if (!this.#address) this.#start();
    else if (this.#loaded !== hash) this.#load();
  }
  disconnectedCallback() { this.#dropHits(); this.#find?.stop(); }

  // ---- errors ----------------------------------------------------------------------------------------
  #fail(e: unknown) {
    const s = describe(e);
    if (s.where === "none") { this.#forget(); return; }
    if (s.where === "address") { this.#start(s.key); return; }
    if (s.where === "inline") {
      this.#renderBar();
      this.#parts.main!.replaceChildren(el("p", { role: "status" }, this.#t(s.key)));
      return;
    }
    this.#bar(s);
    this.#parts.main!.replaceChildren();
  }
  #bar(s: Shown) {
    const t = this.#t;
    this.#parts.alert!.replaceChildren(el("div", { class: "wiki-alert" }, t(s.key),
      s.hint ? el("div", { class: "wiki-muted" }, s.hint) : null,
      s.retry ? el("button", { type: "button", onclick: () => (this.#address ? this.#load() : this.#start()) }, t("wiki-reload")) : null));
  }
}

if (typeof customElements !== "undefined" && !customElements.get("wiki-viewer")) customElements.define("wiki-viewer", WikiViewer as unknown as CustomElementConstructor);
