// The content of one node: its heading, the bands, the object view, the body, the Markdown files, the
// links in them and downloads. Which node is shown, the tree and the list of files belong to the page
// (wiki.ts), which hands over each node and puts the result in its place.
import * as ui from "@i3cm/ui";
import { formatAddress, objectAddress, type Address } from "./address.ts";
import { parseView, get, frontOf, needsOlder, type FrontMatter } from "./frontmatter.ts";
import { pathOf, placed, classify, walk, type Target } from "./links.ts";
import { describe, type Shown } from "./errors.ts";
import { buildModel, defaultViews, typeInfo, showValue, type Entry, type TypeInfo, type ObjectModel } from "./object-view-model.ts";
import * as reads from "./reads.ts";
import type { Api, NodeOut } from "./reads.ts";
import * as settings from "./settings.ts";

export type T = (key: string, args?: Record<string, unknown>) => string;
/** The children of a node; `truncated`: there are more. */
export type Kids = NodeOut[] & { truncated?: boolean };

/** What the page offers its content. */
export type Viewer = {
  /** As the frame last set them. */
  readonly api: Api; readonly t: T; readonly lang: string;
  /** The key of the page in addresses. */
  key: string;
  go: (ad: Address) => void;
  children: (node: string) => Promise<NodeOut[]>;
  /** Where objects stand in a view, and the types that stand at its top. */
  locate: (view: string, ids: string[]) => Promise<{ chains: Record<string, unknown>; kinds: Set<string> | null }>;
  /** The keys of the browser settings. */
  keys: () => Promise<{ open: string }>;
  /** A message in the error bar. */
  message: (s: Shown) => void;
  signedOut: () => void;
};
/** A node to show. */
export type Given = {
  address: Address;
  entry: NodeOut;
  /** The nodes from the top of the view down to this one; null when they could not be had, until a link needs them. */
  path: NodeOut[] | null;
  /** Its view file, null without one. */
  md: string | null;
  /** Its children, needed for the start page of a view; empty while they are not there yet. */
  kids: Kids;
  /** Whether this node is still the one shown. */
  shown: () => boolean;
};
/**
 * `page`: the node has a page of its own; `texts` builds the Markdown files among its children;
 * `links` looks up the links of its body, once the parts are in the document.
 */
export type Made = { heading: HTMLElement; parts: Node[]; page: boolean; texts: (kids: Kids) => Texts | null; links: () => void };
/** `open` unfolds the Markdown file of a name; its part of the page comes back once the text stands in it. */
export type Texts = { element: HTMLElement; open: Map<string, () => Promise<HTMLElement>> };
/** The name of a file as the frame's tree writes it into the address. */
export const fileName = (k: NodeOut) => k.name ?? k.displayName ?? "";

const { el } = ui as unknown as { el: (tag: string, attrs?: Record<string, unknown> | null, ...kids: unknown[]) => HTMLElement };
/** The frame's Markdown renderer, once @i3cm/ui exports it; until then the body is shown as text. */
const renderMarkdown = (ui as Record<string, unknown>).renderMarkdown as ((md: string, o: object) => DocumentFragment) | undefined;

/** The frame's renderer for descriptions of default views; without it they are shown as text. */
const renderDescription = (ui as Record<string, unknown>).renderDescription as ((md: string) => Node) | undefined;

/** The frame's address of an object, outside the wiki; null for what is no object id, or without the export. */
const appHref = (id: string): string | null => {
  try { return (ui as unknown as { objectHref?: (id: string) => string }).objectHref?.(id) ?? null; } catch { return null; }
};

/** Links resolved in advance per text: the first 50. */
const AHEAD = 50;
/** Markdown files larger than this are offered for download instead of being shown. */
const TEXT_LIMIT = 1024 * 1024;

const enc = encodeURIComponent;
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Icon, name and type of a default view: a line of the object view, the head of a hit. */
export function entryLine(e: { icon: string | null; type: string; name: string }, name: HTMLElement) {
  // the file only gives the shape of the icon: it is a mask, never content of the page
  const icon = el("span", { class: e.icon ? "wiki-icon" : "wiki-icon wiki-icon-none", "aria-hidden": "true" });
  if (e.icon) icon.style?.setProperty("--wiki-icon", `url("${e.icon}")`);
  return [icon, e.name ? name : null, e.type ? el("span", { class: "wiki-chip" }, e.type) : null];
}

export class Content {
  #page: Viewer;
  /** Object views built so far, for ids of their own. */
  #made = 0;
  /** Type descriptions as the signed-in account sees them. */
  #typeCache = new Map<string, Promise<TypeInfo>>();
  #resolved = new WeakMap<Element, Promise<NodeOut | null>>();

  constructor(page: Viewer) { this.#page = page; }

  /** Drops what was seen with the current sign-in. */
  forget() { this.#typeCache.clear(); }

  get #t(): T { return this.#page.t; }

  link(text: string, ad: Address) {
    return el("a", { href: formatAddress(this.#page.key, ad), onclick: (ev: MouseEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
      ev.preventDefault(); this.#page.go(ad);
    } }, text);
  }

  /** Builds what the page shows of a node; null when another one was asked for meanwhile. */
  async show(at: Given): Promise<Made | null> {
    const t = this.#t, { address: ad, entry: node, kids } = at;
    const out: Node[] = [];
    const heading = el("h2", { tabindex: "-1" }, node.displayName || node.name || ad.a);
    out.push(heading);
    // the start page of a view: its root, or the child `_index` rendered in its place
    let view = at.md != null ? parseView(at.md) : null;
    if (!view && !ad.n) {
      const idx = kids.find((k) => pathOf(k) === "_index" && !k.file);
      if (idx) {
        const text = await reads.index(this.#page.api, ad.a, idx.node, "_index").catch(() => null);
        if (!at.shown()) return null;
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
          const obj = await (await this.#page.api(`/v1/objects/${enc(id)}?at=${ad.v}`)).json();
          if (!at.shown()) return null;
          front = frontOf(obj, front, ad.v);
        } catch (e) {
          if (!at.shown()) return null;
          const s = describe(e, "version");
          if (s.where !== "band") throw e;
          out.push(el("div", { class: "wiki-band", role: "status" }, t(s.key), " ", this.link(t("wiki-version-current"), { ...ad, v: null })));
          front = view?.front ?? null;
          bodyCurrent = false;
        }
      }
      if (front && get(front, "_version") === ad.v) out.push(this.#band(ad, bodyCurrent));
    }
    // below a frozen object: the node in its state then, of which the kernel tells nothing of today
    const pinned = node.pinned === true;
    if (pinned) out.push(this.#pinnedBand(at));
    if (front) out.push(await this.#objectView(at, front, ad.v == null && !pinned));
    const article = view ? this.#body(at, view.body, view.source) : null;
    if (article) out.push(article);
    return { heading, parts: out, page: !!view, texts: (kids) => this.#texts(at, kids), links: () => {
      const body = article?.querySelector(".wiki-body");
      if (body) this.#resolveAhead(at, body);
    } };
  }

  #band(ad: Address, bodyCurrent: boolean) {
    const t = this.#t;
    return el("div", { class: "wiki-band", role: "status" },
      t("wiki-version-band", { version: ad.v }), bodyCurrent ? ` — ${t("wiki-version-body-current")}` : "",
      ` — ${t("wiki-version-links-current")} — `, this.link(t("wiki-version-current"), { ...ad, v: null }));
  }

  #pinnedBand(at: Given) {
    const t = this.#t, node = at.entry, by = at.path?.find((c) => !!c.id && c.id === node.via);
    const name = by?.displayName || by?.name;
    // the way to today stands outside the status: when it changes, the band is not announced again
    return el("div", { class: "wiki-band" },
      el("span", { role: "status" }, name ? t("wiki-pinned-band", { name }) : t("wiki-pinned-band-unnamed")),
      node.id ? this.#today(at, node.id) : null);
  }

  /** The link to the current state; a text takes its place when the kernel answers that it cannot be read. */
  #today(at: Given, id: string) {
    const t = this.#t, link = this.link(t("wiki-pinned-current"), { a: "_id", n: `o:${id}`, v: null, q: "" });
    const way = el("span", {}, " — ", link);
    this.#page.api(`/v1/objects/${enc(id)}`).catch((e) => {
      if (!at.shown()) return;
      const { where } = describe(e);
      if (where === "none") return this.#page.signedOut();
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
  async #objectView(at: Given, front: FrontMatter, current: boolean) {
    const t = this.#t, node = at.entry;
    const types = get(front, "_type");
    const list = Array.isArray(types) ? types.filter((x): x is string => typeof x === "string") : [];
    const room = get(front, "_room"), oid = get(front, "_id");
    const now = current && typeof oid === "string" && oid ? `/v1/objects/${enc(oid)}` : null;
    const [infos, roomName, views, frozen] = await Promise.all([
      Promise.all(list.map((ty) => this.#type(ty))),
      typeof room === "string" ? this.#roomName(room) : Promise.resolve(null),
      // only of the current state; when they cannot be had, the line below shows the same object
      now ? this.#page.api(`${now}/default-views`).then((r) => r.json()).then((x) => defaultViews(x, list)).catch(() => null) : null,
      // neither the front matter nor the default views tell; the mark only explains, so a failure is silent
      now ? this.#page.api(now).then((r) => r.json()).then((x) => x?.frozen === true).catch(() => false) : false,
    ]);
    const m = buildModel(front, node, infos, roomName === false ? null : roomName);
    if (roomName === false) m.roomLabel = t("wiki-part-failed");
    const keys = await this.#page.keys();
    const open = settings.readOpen(keys.open);
    const id = `wiki-object-${++this.#made}`;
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
      ? views.entries.map((e) => el("span", { class: "wiki-entry" }, entryLine(e, el("span", { class: "wiki-object-title" }, e.name))))
      : [el("span", { class: "wiki-object-title" }, m.title)]),
    ...(views?.rest ?? m.types).map((ty) => el("span", { class: "wiki-chip" }, ty)),
    m.roomLabel ? el("span", { class: "wiki-muted" }, `${t("wiki-room")}: ${m.roomLabel}`) : null,
    m.version != null ? el("span", { class: "wiki-muted" }, `${t("wiki-version")} ${m.version}`) : null,
    frozen ? el("span", { class: "wiki-frozen" }, t("wiki-frozen")) : null,
    state);
    // the list of versions belongs to the object of today
    const versionList = el("div", { class: "wiki-versions" });
    const versions = m.id && m.version != null && !node.pinned
      ? el("button", { type: "button", class: "wiki-versions-button", onclick: () => this.#versions(at, m.id!, versionList) }, t("wiki-versions")) : null;
    return el("section", { class: "wiki-object", "aria-label": t("wiki-object-view") },
      el("div", { class: "wiki-object-head" }, toggle, versions), versionList, body);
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
    const t = this.#t, lang = this.#page.lang || "en";
    const href = m.id && !pinned ? appHref(m.id) : null;
    const yesNo: [string, string] = [t("wiki-yes"), t("wiki-no")];
    const rows = m.attributes.map((r) => el("tr", {}, el("th", { scope: "row" }, r.label),
      el("td", {}, r.kind === "object" ? el("pre", {}, showValue(r, lang, yesNo)) : showValue(r, lang, yesNo))));
    const parts: Node[] = [];
    if (m.id) parts.push(el("p", {}, `${t("wiki-id")}: `,
      // below a frozen object only the band leads to the object of today
      pinned ? el("code", {}, m.id) : el("a", { href: objectAddress(this.#page.key, m.id), onclick: (ev: MouseEvent) => {
        if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button !== 0) return;
        ev.preventDefault(); this.#page.go({ a: "_id", n: `o:${m.id!.toLowerCase()}`, v: null, q: "" });
      } }, el("code", {}, m.id)), " ",
      el("button", { type: "button", onclick: () => navigator.clipboard?.writeText(m.id!).catch(() => {}) }, t("wiki-copy")),
      // the frame's own address: this link leaves the wiki, so no click is caught
      href ? [" ", el("a", { href }, t("wiki-open-object"))] : null));
    if (rows.length) parts.push(el("table", {}, el("tbody", {}, rows)));
    if (m.bad.length) parts.push(el("div", {}, el("p", { class: "wiki-muted" }, t("wiki-line-unreadable")), el("pre", {}, m.bad.join("\n"))));
    if (m.system.length) parts.push(el("details", {}, el("summary", {}, t("wiki-system")),
      el("table", {}, el("tbody", {}, m.system.map((r) => el("tr", {}, el("th", { scope: "row" }, r.key), el("td", {}, showValue(r, this.#page.lang || "en", yesNo))))))));
    return parts;
  }

  #type(name: string): Promise<TypeInfo> {
    let p = this.#typeCache.get(name);
    if (!p) {
      p = this.#page.api(`/v1/types/${enc(name)}`).then((r) => r.json()).then(typeInfo)
        .catch(() => { this.#typeCache.delete(name); return new Map() as TypeInfo; });
      this.#typeCache.set(name, p);
    }
    return p;
  }
  /** The room's name; null when it has none or may not be read (the short id stands then), false when it failed. */
  async #roomName(id: string): Promise<string | null | false> {
    try {
      const path = await (await this.#page.api(`/v1/rooms/${enc(id)}/path`)).json();
      const last = Array.isArray(path) ? path[path.length - 1] : null;
      return typeof last === "string" ? last : (last?.name ?? last?.displayName ?? null);
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      return status === 403 || status === 404 ? null : false;
    }
  }

  /** The versions of the object, from the frame's version list; a chosen version sets `v`. */
  #versions(at: Given, id: string, host: HTMLElement) {
    if (!customElements.get("base-version-history")) return;
    host.querySelector("base-version-history")?.remove();
    const h = document.createElement("base-version-history") as HTMLElement & Record<string, unknown>;
    h.addEventListener("version-open", (ev: Event) => {
      const v = Number((ev as CustomEvent).detail?.version);
      if (Number.isInteger(v) && v > 0) this.#page.go({ ...at.address, v });
    });
    Object.assign(h, { api: this.#page.api, t: this.#t, lang: this.#page.lang, selectOnly: true });
    host.append(h);
    h.objectId = id;
  }

  // ---- body and links -----------------------------------------------------------------------------
  /** Markdown as the page shows it, with its links taken over by the viewer. */
  #markdown(at: Given, md: string) {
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
      // an object has a lasting address, known without a request
      for (const a of (rendered as DocumentFragment).querySelectorAll("a[href^='#link:']")) {
        const c = classify(this.#target(a));
        if (c.kind === "id") this.#lead(a, objectAddress(this.#page.key, c.id));
      }
      content.append(rendered);
    } else content.append(el("pre", { class: "wiki-source" }, md));
    content.addEventListener("click", (ev) => {
      const a = (ev.target as Element).closest?.("a[href^='#link:'], a[data-link][href]");
      if (!a) return;
      const m = ev as MouseEvent;
      // a link with an address of its own, opened in a new tab, is the browser's
      if (a.hasAttribute("data-link") && (m.ctrlKey || m.metaKey || m.shiftKey || m.button !== 0)) return;
      ev.preventDefault();
      this.#follow(at, a);
    });
    return content;
  }

  #body(at: Given, md: string, source: string) {
    const t = this.#t;
    const content = this.#markdown(at, md);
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

  /** Where a path link begins; null while the folder above the node is not known. */
  #start(at: Given, a: Element, c: Extract<Target, { kind: "path" }>) {
    const { address: { n }, entry, path } = at;
    if (c.from === "root") return { node: "" };
    // a link in a Markdown file of the node starts at the node that holds the file
    if (a.closest?.(".wiki-text")) return { node: n };
    const self = n ? { node: n, name: pathOf(entry) ?? "" } : undefined;
    // above the root is nothing, and a link that begins with the node's own name starts at the node
    if (!path && self && c.segments[0] !== self.name.normalize("NFC")) return null;
    return { node: path && path.length > 1 ? path[path.length - 2].node : "", self };
  }

  /**
   * Resolves a path link; null when it leads nowhere. Kept per link while the node is shown. Fails when
   * a request fails, as nothing is known of the target then; the next call asks again.
   */
  #resolve(at: Given, a: Element): Promise<NodeOut | null> {
    let p = this.#resolved.get(a);
    if (!p) {
      const c = classify(this.#target(a));
      if (c.kind !== "path") return Promise.resolve(null);
      // a folder that may not be read looks like one that is not there
      const children = (n: string) => this.#page.children(n).catch((e) => (e?.status === 403 || e?.status === 404 ? [] : Promise.reject(e)));
      p = (async () => {
        let from = this.#start(at, a, c);
        if (!from) {
          const path = await reads.path(this.#page.api, at.address.a, at.address.n);
          if (!Array.isArray(path)) throw new Error("no path");
          at.path = path;
          from = this.#start(at, a, c)!;
        }
        return walk(from.node, c.segments, children, from.self, c.md) as Promise<NodeOut | null>;
      })();
      this.#resolved.set(a, p);
      p.catch(() => this.#resolved.delete(a));
    }
    return p;
  }

  /**
   * Resolves up to AHEAD path links of one rendered text in advance (the body, or one Markdown file).
   * What cannot be told stays a link, and a click asks again.
   */
  #resolveAhead(at: Given, scope: Element) {
    const links = [...scope.querySelectorAll("a[href^='#link:']")]
      .filter((a) => { const c = classify(this.#target(a)); return c.kind === "path" && !!this.#start(at, a, c); }).slice(0, AHEAD);
    for (const a of links) this.#resolve(at, a).then((hit) => { if (at.shown()) this.#mark(at, a, hit); }, () => {});
  }

  /** Gives a link the address of its target, for a new tab, the middle button and copying. */
  #lead(a: Element, href: string) {
    a.setAttribute("data-link", (a.getAttribute("href") ?? "").slice("#link:".length));
    a.setAttribute("href", href);
  }

  #mark(at: Given, a: Element, hit: NodeOut | null) {
    const t = this.#t;
    if (hit) {
      if (!hit.file) this.#lead(a, formatAddress(this.#page.key, { a: at.address.a, n: hit.node, v: null, q: "" }));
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

  async #follow(at: Given, a: Element) {
    const ad = at.address;
    const c = classify(this.#target(a));
    if (c.kind === "dead") return this.#mark(at, a, null);
    if (c.kind === "id") {
      try {
        const { chains, kinds } = await this.#page.locate(ad.a, [c.id]);
        if (!at.shown()) return;
        const node = placed(chains?.[c.id], kinds);
        if (node) return this.#page.go({ a: ad.a, n: node, v: null, q: "" });
      } catch { /* the view `_id` below */ }
      if (!at.shown()) return;
      return this.#page.go({ a: "_id", n: `o:${c.id}`, v: null, q: "" });
    }
    let hit: NodeOut | null;
    try { hit = await this.#resolve(at, a); } catch (e) {
      if (!at.shown()) return;
      if (describe(e).where === "none") return this.#page.signedOut();
      return this.#page.message({ key: "wiki-target-unknown", where: "bar", retry: false });
    }
    if (!at.shown()) return;
    if (!hit) {
      this.#mark(at, a, null);
      if (!c.bare) this.#page.message({ key: "wiki-target-not-found", where: "bar", retry: false });
      return;
    }
    if (hit.file) return this.download(ad.a, hit);
    this.#page.go({ a: ad.a, n: hit.node, v: null, q: "" });
  }

  /**
   * Markdown files of the node, rendered below its body: the first open, any further ones folded
   * and fetched when opened. They are fetched like every other file, only as text.
   */
  #texts(at: Given, kids: Kids): Texts | null {
    const md = kids.filter((k) => k.file && /\.md$/i.test(pathOf(k) ?? ""));
    if (!md.length) return null;
    const aspect = at.address.a;
    const fill = async (host: HTMLElement, k: NodeOut) => {
      host.replaceChildren(el("p", { class: "wiki-muted", role: "status" }, this.#t("wiki-loading")));
      if ((k.size ?? 0) > TEXT_LIMIT) { host.replaceChildren(this.#tooLarge(aspect, k)); return; }
      await reads.file(this.#page.api, aspect, k.node, pathOf(k) ?? "").then((r) => r.text()).then(
        (text) => {
          if (!at.shown()) return;
          if (new Blob([text]).size > TEXT_LIMIT) return host.replaceChildren(this.#tooLarge(aspect, k));
          const shown = this.#markdown(at, text);
          host.replaceChildren(shown); this.#resolveAhead(at, shown);
        },
        () => { if (at.shown()) host.replaceChildren(this.#notLoadedText(host, k, fill)); });
    };
    const open: Texts["open"] = new Map();
    const parts = md.map((k, i) => {
      const host = el("div");
      let filled: Promise<void> | null = null;
      const load = () => (filled ??= fill(host, k));
      const title = k.displayName || k.pathName || k.name || "";
      if (i === 0) {
        const s = el("section", { class: "wiki-text" }, el("h3", {}, title), host);
        open.set(fileName(k), () => load().then(() => s));
        load();
        return s;
      }
      const d = el("details", { class: "wiki-text" }, el("summary", {}, title), host) as HTMLDetailsElement;
      d.addEventListener("toggle", () => { if (d.open) load(); });
      open.set(fileName(k), () => { d.open = true; return load().then(() => d); });
      return d;
    });
    return { element: el("div", { class: "wiki-texts" }, parts), open };
  }
  #tooLarge(aspect: string, k: NodeOut) {
    const t = this.#t;
    return el("p", { class: "wiki-muted" }, t("wiki-too-large"), " ",
      el("button", { type: "button", onclick: () => this.download(aspect, k) }, t("wiki-download")));
  }
  #notLoadedText(host: HTMLElement, k: NodeOut, fill: (h: HTMLElement, k: NodeOut) => void) {
    const t = this.#t;
    return el("span", { class: "wiki-muted" }, t("wiki-part-failed"), " ",
      el("button", { type: "button", onclick: () => fill(host, k) }, t("wiki-reload")));
  }

  // ---- files ---------------------------------------------------------------------------------
  /** A file is fetched by script and offered as a download, never opened as a page. */
  async download(aspect: string, node: NodeOut) {
    try {
      // a file is listed with the node that holds it and its own name
      const r = await reads.file(this.#page.api, aspect, node.node, pathOf(node) ?? "");
      // never shown by the browser itself: the bytes as a download only
      const url = URL.createObjectURL(new Blob([await r.blob()], { type: "application/octet-stream" }));
      const link = el("a", { href: url, download: pathOf(node) || "file" });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      const s = describe(e);
      if (s.where === "none") return this.#page.signedOut();
      this.#page.message(s.where === "bar" ? s : { key: "wiki-target-not-found", where: "bar", retry: false });
    }
  }
}
