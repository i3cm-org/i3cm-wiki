// Entry of the module's browser code: the frame imports modules/wiki/wiki.js and shows the page
// template, which holds <wiki-viewer>. The viewer shows one node of a view as the kernel presents it
// to agents: the object view from the front matter, the rendered body, the children, and links that
// lead on. It reads with the reader's session and writes nothing.
import * as ui from "@i3cm/ui";
import { parseAddress, formatAddress, withoutSearch, PAGE_KEYS, type Address } from "./address.ts";
import { kindsOf, pathOf } from "./links.ts";
import { describe, lostMarker, type Shown } from "./errors.ts";
import { searchPath, searches, nextMarker, hitsOf, countLine, notesOf, hitTarget, WAIT, type Hit, type Note } from "./search.ts";
import { childSearch, hasSearch } from "./child-search.ts";
import { Content, entryLine, type Kids, type Made, type T } from "./content.ts";
import * as reads from "./reads.ts";
import type { Api, NodeOut, View } from "./reads.ts";
import * as settings from "./settings.ts";

const { I3cmElement, el } = ui as unknown as {
  I3cmElement: typeof HTMLElement;
  el: (tag: string, attrs?: Record<string, unknown> | null, ...kids: unknown[]) => HTMLElement;
};

/** Children: 1,000 per request, at most 5 requests. */
const PAGE = 1000, MAX_PAGES = 5;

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
  #views: View[] | null = null;
  #keys: { open: string; aspect: string } | null = null;
  #api: unknown = undefined;
  #crumbs: NodeOut[] = [];
  #crumbsFailed = false;
  #folders = new Map<string, Promise<NodeOut[]>>();
  /** Names in paths of nodes met in listings (the fallback name when names collide), by node. */
  #names = new Map<string, string>();
  /** The types that stand at the top of a view, by view; asked for when first needed. */
  #kinds = new Map<string, Set<string>>();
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

  #content = ((page) => new Content({
    get api() { return page.api; }, get t() { return page.#t; }, get lang() { return page.lang; }, key: pageKey,
    go: (ad) => page.go(ad), children: (node) => page.#children(node), locate: (view, ids) => page.#locate(view, ids), keys: () => page.#me(),
    message: (s) => page.#bar(s), signedOut: () => page.#forget(), connected: () => page.isConnected
  }))(this);

  /** Drops everything seen with the current sign-in. */
  #forget() {
    this.#keys = null; this.#views = null;
    this.#find?.stop();
    this.#content.forget(); this.#folders.clear(); this.#names.clear(); this.#kinds.clear();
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
      const all = await reads.views(api);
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
      reads.locate(this.api, view, ids),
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
          : this.#content.link(c.displayName || c.name || "", { a: this.#address!.a, n: c.node, v: null, q: "" }));
      })));
    this.#parts.view!.replaceChildren(el("label", {}, t("wiki-view"), " ", select));
    this.#parts.crumbs!.replaceChildren(this.#crumbsFailed ? this.#notLoaded() : crumbs);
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
      const known = this.#names.get(`${ad.a}\n${ad.n}`);
      const [views, entry, crumbs] = await Promise.all([
        this.#listViews().catch(() => []),
        reads.entry(this.api, ad.a, ad.n, known),
        reads.path(this.api, ad.a, ad.n).catch(() => null),
      ]);
      if (seq !== this.#seq || !this.isConnected) return;
      this.#views = views.length ? views : this.#views;
      const node: NodeOut = entry;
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
      const text = node.id ? reads.index(this.api, ad.a, ad.n, pathOf(node), ad.v).catch((e) => (e?.status === 404 ? null : Promise.reject(e))) : null;
      const kids = this.#children(ad.n).catch((e) => { if (seq === this.#seq && this.isConnected && describe(e).where === "none") this.#forget(); return null; });
      const md = await text;
      if (seq !== this.#seq) return;
      await this.#show(seq, node, md, kids);
    } catch (e) { if (seq === this.#seq) this.#fail(e); }
  }

  /** The children of a node, paged; kept per folder while this node is shown, unless they fail. */
  #children(node: string): Promise<Kids> {
    let p = this.#folders.get(node);
    if (!p) {
      const a = this.#address!.a, api = this.api;
      p = (async () => {
        const out: Kids = [];
        let next: string | null = null;
        for (let i = 0; i < MAX_PAGES; i++) {
          // the kernel leaves out what may not be read after it has cut the page, so a page may be short
          // or empty and not the last: only the marker tells
          const { nodes: page, next: then }: reads.Page = await reads.children(api, a, node, PAGE, next);
          const seen = new Set(out.map((c) => `${c.node}\n${c.file ? pathOf(c) : ""}`));
          const fresh = page.filter((c) => !seen.has(`${c.node}\n${c.file ? pathOf(c) : ""}`));
          for (const c of fresh) if (!c.file && api === this.api) this.#names.set(`${a}\n${c.node}`, pathOf(c) ?? "");
          out.push(...fresh);
          if (!then) return out;
          // a marker that comes back, or a page that only repeats what is there, leads nowhere
          if (then === next || (page.length && !fresh.length)) break;
          next = then;
        }
        out.truncated = true;
        return out;
      })();
      this.#folders.set(node, p);
      p.catch(() => { if (this.#folders.get(node) === p) this.#folders.delete(node); });
    }
    return p;
  }

  /** A part that failed, with a way to try again. */
  #notLoaded() {
    const t = this.#t;
    return el("span", { class: "wiki-muted" }, t("wiki-part-failed"), " ",
      el("button", { type: "button", onclick: () => this.#load() }, t("wiki-reload")));
  }

  /**
   * Puts a node into the page, and the focus on it. The text of an object does not wait for the children,
   * which follow below it; elsewhere they are the content, so both appear together.
   */
  async #show(seq: number, node: NodeOut, md: string | null, coming: Promise<Kids | null>) {
    const kids = md == null ? await coming ?? [] : [];
    if (seq !== this.#seq) return;
    const made = await this.#content.show({ address: withoutSearch(this.#address!), entry: node, path: this.#crumbsFailed ? null : this.#crumbs, md, kids, shown: () => seq === this.#seq });
    if (!made || seq !== this.#seq || !this.isConnected) return;
    const below = el("div", {}, el("p", { class: "wiki-muted", role: "status" }, this.#t("wiki-children-loading")));
    this.#parts.main!.replaceChildren(...made.parts, below);
    // who is typing a search stays in the field
    if (!this.#search && document.activeElement !== this.#input) made.heading.focus();
    made.links();
    // children that are there already take the place of the line before anything is drawn
    const then = await coming;
    if (seq === this.#seq && this.isConnected) below.replaceChildren(...this.#below(made, then));
  }
  /** What stands below the text of a node: its Markdown files and the list of its children; null when these failed. */
  #below(made: Made, kidsOrNull: Kids | null): Node[] {
    const kids = kidsOrNull ?? [], texts = made.texts(kids), out: Node[] = texts ? [texts] : [];
    // shortened before the first entry that may be read: the list says so, and its search goes on
    if (kids.length || kids.truncated) out.push(this.#childList(kids));
    if (!kidsOrNull) out.push(el("p", {}, this.#notLoaded()));
    else if (!made.page && !kids.length && !kids.truncated) out.push(el("p", { class: "wiki-muted" }, this.#t("wiki-empty")));
    return out;
  }

  // ---- children ------------------------------------------------------------------------------------
  #childList(kids: Kids) {
    const t = this.#t, { a, n } = this.#address!;
    // at the root `_index` is the start page
    const shown = (k: NodeOut) => pathOf(k) !== "_index" || !!n;
    const item = (k: NodeOut) => el("li", {},
      k.file
        ? el("button", { type: "button", onclick: () => this.#content.download(a, k) }, k.displayName || k.name || "")
        : this.#content.link(k.displayName || k.name || "", { a, n: k.node, v: null, q: "" }),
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
        el("div", { class: "wiki-hit-head" }, entryLine(x, a)),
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
