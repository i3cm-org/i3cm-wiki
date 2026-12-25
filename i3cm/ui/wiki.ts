// Entry of the module's browser code: the frame imports modules/wiki/wiki.js and shows the page
// template, which holds <wiki-viewer>. The viewer puts the frame's tree of all views beside the node
// selected in it, shown as the kernel presents it to agents: the object view from the front matter, the
// rendered body, the files, and links that lead on. It reads with the reader's session and writes nothing.
import * as ui from "@i3cm/ui";
import { parseAddress, formatAddress, nodeOf, withoutSearch, PAGE_KEY, type Address } from "./address.ts";
import { kindsOf, pathOf } from "./links.ts";
import { describe, lostMarker, type Shown } from "./errors.ts";
import { searchPath, searches, nextMarker, hitsOf, countLine, notesOf, hitTarget, WAIT, type Hit, type Note } from "./search.ts";
import { Content, entryLine, fileName, type Kids, type Made, type T, type Texts } from "./content.ts";
import * as reads from "./reads.ts";
import type { Api, NodeOut, View } from "./reads.ts";
import * as settings from "./settings.ts";

const { I3cmElement, el } = ui as unknown as {
  I3cmElement: typeof HTMLElement;
  el: (tag: string, attrs?: Record<string, unknown> | null, ...kids: unknown[]) => HTMLElement;
};

/** Children: 1,000 per request, at most 5 requests. */
const PAGE = 1000, MAX_PAGES = 5;

/** The frame's building block. `select` moves its selection only: the address stays, no event follows. */
type Tree = HTMLElement & { select(aspect: string, node: string): Promise<boolean> };
/** Who asks for a node: a step in the page takes the focus along, one in the tree leaves it there and is announced. */
type By = "step" | "tree" | null;

const CSS = `
wiki-viewer { display: grid; grid-template-columns: minmax(200px, 320px) minmax(0, 1fr); gap: 16px; padding: 12px 16px; }
.wiki-tree { position: sticky; top: 0; align-self: start; min-width: 0; max-height: calc(100vh - 8rem); overflow: auto; }
.wiki-page { min-width: 0; max-width: 72rem; }
@media (max-width: 720px) { wiki-viewer { grid-template-columns: minmax(0, 1fr); } .wiki-tree { position: static; max-height: 40vh; } }
.wiki-said { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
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
.wiki-files ul { padding-left: 1.2em; }
.wiki-files [aria-current] { font-weight: 600; outline: 2px solid var(--colorBrandStroke1, #0f6cbd); outline-offset: 2px; }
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
  #parts = { tree: null as HTMLElement | null, alert: null as HTMLElement | null, main: null as HTMLElement | null, said: null as HTMLElement | null };
  #tree: Tree | null = null;
  /** The address bar as last read or written here. When it differs, the tree has moved on and its `select` follows. */
  #at = "";
  /** The address of the node last asked for (without file and search); "" when none is. */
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
  /** The files of the node shown, by name: their rows and the Markdown files; `all`: none is left out. */
  #files: { rows: Map<string, HTMLElement>; texts: Texts["open"]; all: boolean } | null = null;

  #content = ((page) => new Content({
    get api() { return page.api; }, get t() { return page.#t; }, get lang() { return page.lang; }, key: PAGE_KEY,
    go: (ad) => page.go(ad), children: (node) => page.#children(node), locate: (view, ids) => page.#locate(view, ids), keys: () => page.#me(),
    message: (s) => page.#bar(s), signedOut: () => page.#forget()
  }))(this);

  /** Drops everything seen with the current sign-in. */
  #forget() {
    this.#keys = null; this.#views = null;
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
    this.#parts.tree = el("div", { class: "wiki-tree" });
    this.#parts.alert = el("div", { role: "alert" });
    this.#parts.main = el("div", { class: "wiki-main" });
    this.#parts.said = el("p", { class: "wiki-said", role: "status" });
    // the form is made once and never moved, so that the field keeps focus and cursor
    this.replaceChildren(el("style", {}, CSS), this.#parts.tree,
      el("div", { class: "wiki-page" }, this.#searchForm(), this.#parts.alert, this.#hitRegion(), this.#parts.main, this.#parts.said));
    this.#read(null);
  }

  /** After another sign-in: nothing shown stays, also not the node behind the hits; all is asked for anew. */
  #again() {
    this.#seq++;
    this.#loaded = ""; this.#crumbs = []; this.#crumbsFailed = false;
    this.#parts.main!.replaceChildren(); this.#parts.alert!.replaceChildren(); this.#parts.said!.replaceChildren();
    this.#tree = null; this.#parts.tree!.replaceChildren();
    if (this.#address?.a) this.#plant();
    if (this.#search) this.#ask(this.#search.q, this.#search.all);
    else if (this.#address) this.#load(null);
    else this.#start();
  }

  get #t(): T { return this.t ?? ((k: string) => k); }

  // ---- address and tree ------------------------------------------------------------------------
  /** What the address bar names; null without a view or a search, or when it is invalid. */
  #here(): Address | null {
    const p = parseAddress((this.#at = location.hash));
    return p.ok ? p.address : null;
  }
  /** Follows the address: at the start, and when the tree has moved it. */
  #read(by: By) {
    const ad = this.#here();
    if (!ad?.a) {
      this.#closeSearch();
      this.#address = null;
      return this.#start(parseAddress(this.#at).ok ? undefined : "wiki-address-invalid");
    }
    if (this.#address && formatAddress(PAGE_KEY, ad) === formatAddress(PAGE_KEY, this.#address)) return;
    // the focus is not lost with what stood there, as after Back from an older version
    const on = document.activeElement;
    if (by === "tree" && on !== this.#input && this.contains(on) && !this.#tree?.contains(on)) by = "step";
    this.#address = ad;
    if (!this.#tree) this.#plant();
    return this.#open(by);
  }
  /** Shows what the address names: the hits of a search, else the node, which is not loaded twice. */
  #open(by: By, notice?: string) {
    const ad = this.#address!, node = formatAddress(PAGE_KEY, nodeOf(ad));
    if (ad.q) {
      // the hits stand first; the node of the address is loaded when the search ends
      if (this.#loaded !== node) { this.#seq++; this.#loaded = ""; this.#crumbs = []; this.#crumbsFailed = false; }
      this.#input!.value = ad.q;
      return this.#ask(ad.q, ad.all === true);
    }
    this.#closeSearch();
    if (this.#loaded !== node) return this.#load(by, notice);
    if (by === "step") (this.#parts.main!.querySelector("h2") as HTMLElement | null)?.focus();
    if (this.#files) { this.#parts.alert!.replaceChildren(); this.#toFile(); }
  }
  /**
   * Puts the frame's tree beside the page. It takes its view from the address when it enters the
   * document and would write its first one into an address without: so it waits until a view is chosen.
   */
  #plant() {
    if (!customElements.get("base-aspect-tree")) return this.#parts.tree!.replaceChildren(el("p", { class: "wiki-muted" }, this.#t("wiki-no-tree")));
    this.#tree = el("base-aspect-tree", { aspect: "*", detail: "none" }) as Tree;
    this.#tree.addEventListener("select", () => {
      this.#read("tree");
      const a = this.#address?.a;
      if (a) this.#me().then((keys) => settings.writeAspect(keys.aspect, a));
    });
    this.#parts.tree!.replaceChildren(this.#tree);
  }
  /** Writes the address, marked as the tree marks its own: Back and Forward to it then come as a `select`. */
  #write(how: "pushState" | "replaceState", ad: Address | null) {
    const kept = typeof history.state === "object" ? history.state : null;
    history[how]({ ...kept, i3cmTree: PAGE_KEY }, "", formatAddress(PAGE_KEY, ad));
    this.#at = location.hash;
  }

  /** A step to another address: one entry in the history, without the frame rebuilding the page. */
  go(ad: Address) {
    // the tree may have moved the address and not said so yet
    const bar = parseAddress(location.hash);
    const from = location.hash === this.#at ? this.#address : bar.ok ? bar.address : null;
    if (from && formatAddress(PAGE_KEY, ad) === formatAddress(PAGE_KEY, from)) return;
    this.#closeSearch();
    this.#address = ad;
    this.#write("pushState", ad);
    this.#load("step");
    if (!this.#tree) this.#plant();
    else if (from?.a !== ad.a || from.n !== ad.n || from.f) this.#tree.select(ad.a, ad.n);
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
  /** Without an address: open a view. */
  async #start(notice?: string) {
    const seq = ++this.#seq;
    this.#loaded = "";
    try {
      const [views, keys] = await Promise.all([this.#listViews(), this.#me()]);
      // a page left meanwhile must not write the address of another, nor one the tree has moved on
      if (seq !== this.#seq || !this.isConnected || location.hash !== this.#at) return;
      // a node that is not valid is left for the root of its view
      const last = this.#address?.n ? this.#address.a : "";
      const pick = views.some((v) => v.name === last) ? last : this.#pick(views, keys);
      if (!pick) { this.#parts.main!.replaceChildren(el("p", { class: "wiki-muted" }, this.#t("wiki-no-views"))); return; }
      // a search in the address, also one begun meanwhile, stays there
      const { q = "", all } = this.#here() ?? {};
      this.#address = { a: pick, n: "", v: null, q, ...(all ? { all } : {}) };
      this.#write("replaceState", this.#address);
      if (this.#tree) this.#tree.select(pick, ""); else this.#plant();
      if (!this.#search) await this.#open(null, notice);
    } catch (e) { if (seq === this.#seq) this.#fail(e); }
  }

  // ---- loading a node --------------------------------------------------------------------------
  async #load(by: By, notice?: string) {
    let ad = nodeOf(this.#address!);
    const seq = ++this.#seq;
    const t = this.#t;
    this.#loaded = formatAddress(PAGE_KEY, ad);
    this.#parts.alert!.replaceChildren();
    this.#parts.said!.replaceChildren();
    this.#folders.clear();
    this.#files = null;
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
        this.#loaded = formatAddress(PAGE_KEY, ad);
        if (location.hash === this.#at) this.#write("replaceState", this.#address);
      }
      this.#crumbs = Array.isArray(crumbs) ? crumbs : [];
      this.#crumbsFailed = crumbs === null;
      if (notice) this.#bar({ key: notice, where: "bar", retry: false });
      // only an object has a page of its own; for the root and folders the kernel would make up a
      // heading, so they show their files (the root its child `_index`)
      const text = node.id ? reads.index(this.api, ad.a, ad.n, pathOf(node), ad.v).catch((e) => (e?.status === 404 ? null : Promise.reject(e))) : null;
      const kids = this.#children(ad.n).catch((e) => { if (seq === this.#seq && this.isConnected && describe(e).where === "none") this.#forget(); return null; });
      await this.#show(seq, by, node, await text, kids);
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
      el("button", { type: "button", onclick: () => this.#load("step") }, t("wiki-reload")));
  }

  /**
   * Puts a node into the page. The text of an object does not wait for the children, whose files follow
   * below it; elsewhere they hold the content, so both appear together.
   */
  async #show(seq: number, by: By, node: NodeOut, md: string | null, coming: Promise<Kids | null>) {
    const kids = md == null ? await coming ?? [] : [];
    if (seq !== this.#seq) return;
    const made = await this.#content.show({ address: nodeOf(this.#address!), entry: node, path: this.#crumbsFailed ? null : this.#crumbs, md, kids, shown: () => seq === this.#seq && this.isConnected });
    if (!made || seq !== this.#seq || !this.isConnected) return;
    const below = el("div", {}, el("p", { class: "wiki-muted", role: "status" }, this.#t("wiki-files-loading")));
    this.#parts.main!.replaceChildren(...made.parts, below);
    // who is typing a search stays in the field
    if (by === "step" && !this.#search && document.activeElement !== this.#input) made.heading.focus();
    if (by === "tree") this.#parts.said!.replaceChildren(node.displayName || node.name || this.#address!.a);
    made.links();
    // children that are there already take the place of the line before anything is drawn
    const then = await coming;
    if (seq !== this.#seq || !this.isConnected) return;
    below.replaceChildren(...this.#below(made, then));
    this.#toFile();
  }
  /** What stands below the text of a node: its Markdown files and the list of all its files; null when these failed. */
  #below(made: Made, kids: Kids | null): Node[] {
    if (!kids) return [el("p", {}, this.#notLoaded())];
    const t = this.#t, a = this.#address!.a, texts = made.texts(kids), files = kids.filter((k) => k.file), out: Node[] = texts ? [texts.element] : [];
    const rows = files.map((k) => el("button", { type: "button", onclick: () => this.#content.download(a, k) }, k.displayName || k.name || ""));
    this.#files = { rows: new Map(files.map((k, i) => [fileName(k), rows[i]])), texts: texts?.open ?? new Map(), all: !kids.truncated };
    if (files.length) out.push(el("section", { class: "wiki-files", "aria-label": t("wiki-files") },
      el("h3", {}, t("wiki-files")), el("ul", {}, rows.map((row) => el("li", {}, row)))));
    if (kids.truncated) out.push(el("p", { class: "wiki-muted" }, t("wiki-truncated")));
    if (made.page) return out;
    if (files.length < kids.length || kids.truncated) out.push(el("p", { class: "wiki-muted" }, t("wiki-in-tree")));
    else if (!kids.length) out.push(el("p", { class: "wiki-muted" }, t("wiki-empty")));
    return out;
  }
  /** The file the address names: a Markdown file is unfolded, any other marked in the list; none is downloaded. */
  #toFile() {
    const files = this.#files, f = this.#address?.f;
    if (!files) return;
    for (const row of files.rows.values()) row.removeAttribute("aria-current");
    if (!f) return;
    const text = files.texts.get(f), row = files.rows.get(f);
    if (text) text().then((part) => { if (this.#files === files && this.#address?.f === f) part.scrollIntoView({ block: "start" }); });
    else if (row) { row.setAttribute("aria-current", "true"); row.scrollIntoView({ block: "nearest" }); }
    else if (files.all) this.#bar({ key: "wiki-file-not-found", where: "bar", retry: false });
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
    h.region = el("div", { class: "wiki-hits", hidden: true },
      el("button", { type: "button", onclick: () => this.#endSearch("step") }, this.#t("wiki-search-close")), h.notes, h.count, h.all, h.list, h.foot);
    return h.region;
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
    const q = text.trim(), at = this.#here();
    this.#address = { ...(at ? withoutSearch(at) : { a: "", n: "", v: null }), q, ...(all ? { all: true as const } : {}) };
    this.#write(at?.q ? "replaceState" : "pushState", this.#address);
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
    a.setAttribute("href", formatAddress(PAGE_KEY, ad));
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
  /** The field was emptied or the search closed: back to the node of the address, which is loaded if it was not yet. */
  #endSearch(by: By = null) {
    const active = this.#search !== null;
    this.#closeSearch();
    if (!active) return;
    const at = this.#here();
    this.#address = at?.a ? withoutSearch(at) : null;
    this.#write("replaceState", this.#address);
    if (this.#address) this.#open(by); else this.#start();
  }
  disconnectedCallback() { this.#dropHits(); }

  // ---- errors ----------------------------------------------------------------------------------------
  #fail(e: unknown) {
    const s = describe(e);
    if (s.where === "none") { this.#forget(); return; }
    // only a node leads to the root of a view; a root that is refused would lead to itself again
    if (s.where === "address" && this.#address?.n) { this.#start(s.key); return; }
    if (s.where === "inline") {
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
      s.retry ? el("button", { type: "button", onclick: () => (this.#address?.a ? this.#load("step") : this.#start()) }, t("wiki-reload")) : null));
  }
}

if (typeof customElements !== "undefined" && !customElements.get("wiki-viewer")) customElements.define("wiki-viewer", WikiViewer as unknown as CustomElementConstructor);
