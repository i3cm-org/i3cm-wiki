// Component test of <wiki-viewer> with the frame's minimal DOM and fake api (no browser):
//   I3CM_FRAME_UI=<frame>/ui node --experimental-strip-types --import ./test/ui/frame-hook.mjs --test test/ui/*.test.mjs
// Skipped without I3CM_FRAME_UI. Rendering of Markdown, focus and keyboard are checked in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ui = process.env.I3CM_FRAME_UI;
const skip = ui ? false : "set I3CM_FRAME_UI to the frame's ui/ directory";
const { installDom, fakeApi, settle } = ui ? await import(pathToFileURL(path.join(ui, "lib", "testing.js")).href) : {};
installDom?.();
if (ui) {
  // what the minimal DOM leaves out and the viewer touches
  const P = HTMLElement.prototype;
  P.focus ??= function () {};
  P.removeAttribute ??= function (k) { this.attributes.delete(k); };
  P.hasAttribute ??= function (k) { return this.attributes.has(k); };
  P.contains ??= function (e) { return !!e && (e === this || walk(this).includes(e)); };
  const plain = P.querySelectorAll;
  P.querySelectorAll = function (sel) {
    if (sel === "a[href^='#link:']") return walk(this).filter((e) => e.localName === "a" && e.getAttribute("href")?.startsWith("#link:"));
    return sel.startsWith(".") ? byClass(this, sel.slice(1)) : plain.call(this, sel);
  };
  P.closest ??= function (sel) { for (let e = this; e; e = e.parentNode) if (byClass({ children: [e] }, sel.slice(1))[0] === e) return e; return null; };
  Object.defineProperty(P, "classList", { get() { return { add: (c) => this.setAttribute("class", `${this.getAttribute("class") ?? ""} ${c}`.trim()) }; } });
  globalThis.location = { hash: "" };
  globalThis.history = { state: null, pushState: (s, _t, h) => { history.state = s; location.hash = h; }, replaceState: (s, _t, h) => { history.state = s; location.hash = h; } };
  P.scrollIntoView = function () { (globalThis.scrolled ??= []).push(this); };
  // the frame's tree as the viewer meets it; `met` is the address it found when it was put into the page
  customElements.define("base-aspect-tree", class extends HTMLElement {
    asked = [];
    select(aspect, node) { this.asked.push([aspect, node]); return Promise.resolve(true); }
    set parentNode(p) { this.met = location.hash; }
  });
  globalThis.window = { heard: {}, addEventListener(t, f) { (this.heard[t] ??= []).push(f); }, removeEventListener(t, f) { this.heard[t] = this.heard[t].filter((x) => x !== f); } };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
}

// the minimal DOM keeps textContent from the moment of append: read the tree itself
const text = (e) => (e.localName === "style" ? "" : (e.children ?? []).map((k) => (typeof k === "object" ? text(k) : String(k))).join("") || (e.children?.length ? "" : e.textContent ?? ""));
const walk = (e, out = []) => { for (const k of e.children ?? []) if (typeof k === "object") { out.push(k); walk(k, out); } return out; };

async function open(hash, routes, tag = "wiki-viewer") {
  const { translator } = await import("@i3cm/ui");
  const { WikiViewer } = await import("../../i3cm/ui/wiki.ts");
  if (!customElements.get("wiki-viewer")) customElements.define("wiki-viewer", WikiViewer);
  location.hash = hash;
  const api = fakeApi({
    "GET /v1/me": { body: { id: "acc", _tenant: { id: "t1" } } },
    "GET /v1/aspects": { body: [{ name: "docs", displayName: "Docs" }, { name: "_id", builtin: true }] },
    ...routes,
  });
  const v = document.connect(document.createElement(tag));
  Object.assign(v, { api, context: null, lang: "en", theme: "light", t: translator({}, "en") });
  for (let i = 0; i < 10; i++) await settle();
  return { v, api };
}

test("the module loads against the frame and defines <wiki-viewer>", { skip }, async () => {
  const mod = await import("../../i3cm/ui/wiki.ts");
  assert.equal(typeof mod.WikiViewer, "function");
});

test("the root of a view is read as an entry; its child _index is the start page", { skip }, async () => {
  const { v, api } = await open("#p=wiki/main&a=docs", {
    "GET /v1/aspects/docs/entry?node=": { body: { node: "", file: false, displayName: "Docs", name: "docs" } },
    "GET /v1/aspects/docs/path?node=": { body: [] },
    "GET /v1/aspects/docs/children?node=&limit=1000": { body: [
      { node: "o:1", file: false, displayName: "Start", name: "_index", id: "1" },
      { node: "o:2", file: false, displayName: "Plan", name: "Plan", id: "2" }] },
    "GET /v1/aspects/docs/index?node=o%3A1&name=_index": { body: "Welcome to the docs." },
  });
  const paths = api.calls.map((c) => c.path);
  assert.ok(!paths.some((p) => p.includes("/node?")), "no /node for the root");
  assert.ok(!paths.some((p) => p.startsWith("/v1/aspects/docs/index?node=&")), "no made-up index of the root");
  assert.match(text(v), /Welcome to the docs\./);
  assert.doesNotMatch(text(v), /Plan|Start|wiki-files|wiki-in-tree/, "the entries stand in the tree alone");
});

test("children: the marker of the kernel alone tells whether there is more, and goes back unchanged", { skip }, async () => {
  const K = "GET /v1/aspects/docs/children?node=&limit=1000";
  const kid = (n) => ({ node: `o:${n}`, file: true, displayName: `Entry ${n}`, name: `Entry ${n}`, id: String(n) });
  const at = async (pages) => {
    const { v, api } = await open("#p=wiki/main&a=docs", {
      "GET /v1/aspects/docs/entry?node=": { body: { node: "", file: false, displayName: "Docs", name: "docs" } },
      "GET /v1/aspects/docs/path?node=": { body: [] }, ...pages });
    return { names: walk(v).filter((e) => e.localName === "button").map(text).filter((x) => x.startsWith("Entry")),
      asked: api.calls.filter((c) => c.path.includes("/children")).length, short: /wiki-truncated/.test(text(v)),
      ...(/wiki-empty/.test(text(v)) && { empty: true }), ...(/wiki-in-tree/.test(text(v)) && { tree: true }) };
  };
  const next = (m) => ({ headers: { "i3cm-next": m } });
  // a short page, an empty one, and a marker of a file: nothing of it is the end
  assert.deepEqual(await at({ [K]: { body: [kid(1)], ...next("o:9") }, [`${K}&after=o%3A9`]: { body: [], ...next("o:9#2") }, [`${K}&after=o%3A9%232`]: { body: [kid(2)] } }),
    { names: ["Entry 1", "Entry 2"], asked: 3, short: false });
  // a full page without a marker is the end
  const full = await at({ [K]: { body: Array.from({ length: 1000 }, (_, i) => kid(i)) } });
  assert.deepEqual([full.names.length, full.asked, full.short], [1000, 1, false]);
  // a marker that comes back, and a page that repeats itself
  assert.deepEqual(await at({ [K]: { body: [kid(1)], ...next("m") }, [`${K}&after=m`]: { body: [], ...next("m") } }), { names: ["Entry 1"], asked: 2, short: true, tree: true });
  assert.deepEqual(await at({ [K]: { body: [kid(1)], ...next("m") }, [`${K}&after=m`]: { body: [kid(1)], ...next("n") } }), { names: ["Entry 1"], asked: 2, short: true, tree: true });
  // nothing that may be read before the page stops: shortened, not empty
  assert.deepEqual(await at({ [K]: { body: [], ...next("m") }, [`${K}&after=m`]: { body: [], ...next("m") } }), { names: [], asked: 2, short: true, tree: true });
  assert.deepEqual(await at({ [K]: { body: [] } }), { names: [], asked: 1, short: false, empty: true });
  // never more than five requests
  let n = 0;
  const on = () => ({ body: [kid(++n)], ...next(`m${n}`) });
  const many = await at({ [K]: on, ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`${K}&after=m${i + 1}`, on])) });
  assert.deepEqual([many.names.length, many.asked, many.short], [5, 5, true]);
});

test("an object shows its object view with attributes in the order of its type", { skip }, async () => {
  const md = '---\n_id: "2"\n_type: ["docs:Page"]\n_version: 4\nzeta: 1\ntitle: "Plan"\n---\nBody text';
  const { v } = await open("#p=wiki/main&a=docs&n=o%3A2", {
    "GET /v1/aspects/docs/entry?node=o%3A2": { body: { node: "o:2", file: false, displayName: "Plan", name: "Plan", id: "2", type: "docs:Page" } },
    "GET /v1/aspects/docs/path?node=o%3A2": { body: [{ node: "o:2", displayName: "Plan", name: "Plan" }] },
    "GET /v1/aspects/docs/children?node=o%3A2&limit=1000": { body: [] },
    "GET /v1/aspects/docs/index?node=o%3A2&name=Plan": { body: md },
    "GET /v1/types/docs%3APage": { body: { type: { name: "docs:Page", attributes: [{ name: "title", vt: { kind: "string" } }] }, references: [] } },
  });
  const ths = walk(v).filter((e) => e.localName === "th").map((e) => text(e));
  assert.deepEqual(ths.slice(0, 2), ["title", "zeta"]);
  assert.match(text(v), /Body text/);
});

test("a failed download leaves the page in place and reports in the bar", { skip }, async () => {
  const { v, api } = await open("#p=wiki/main&a=docs&n=o%3A3", {
    "GET /v1/aspects/docs/entry?node=o%3A3": { body: { node: "o:3", file: false, displayName: "Folder", name: "Folder", id: "3" } },
    "GET /v1/aspects/docs/path?node=o%3A3": { body: [] },
    "GET /v1/aspects/docs/children?node=o%3A3&limit=1000": { body: [{ node: "o:3", file: true, displayName: "a.pdf", name: "a.pdf" }] },
    "GET /v1/aspects/docs/index?node=o%3A3&name=Folder": { body: "Text" },
  });
  const btn = walk(v).find((e) => e.localName === "button" && text(e) === "a.pdf");
  assert.ok(btn);
  btn.listeners.click?.forEach((f) => f({})) ?? btn.onclick?.({});
  for (let i = 0; i < 5; i++) await settle();
  assert.ok(api.calls.some((c) => c.path === "/v1/aspects/docs/file?node=o%3A3&name=a.pdf"));
  assert.match(text(v), /Text/, "the page stays");
  assert.match(text(v), /wiki-target-not-found|not found/i);
});

test("a failed path and failed children leave the rest of the page; the files can be loaded again", { skip }, async () => {
  const { v } = await open("#p=wiki/main&a=docs&n=o%3A4", {
    "GET /v1/aspects/docs/entry?node=o%3A4": { body: { node: "o:4", file: false, displayName: "Note", name: "Note", id: "4" } },
    "GET /v1/aspects/docs/path?node=o%3A4": { status: 500, body: { error_id: "x" } },
    "GET /v1/aspects/docs/children?node=o%3A4&limit=1000": { status: 500, body: { error_id: "x" } },
    "GET /v1/aspects/docs/index?node=o%3A4&name=Note": { body: "Still here" },
  });
  assert.match(text(v), /Still here/);
  assert.equal((text(v).match(/wiki-part-failed|not loaded/g) ?? []).length, 1);
});

test("an invalid node in the address opens the view's start with a notice", { skip }, async () => {
  const { v } = await open("#p=wiki/main&a=docs&n=bogus", {
    "GET /v1/aspects/docs/entry?node=bogus": { status: 400, body: { error_id: "aspect.bad_node" } },
    "GET /v1/aspects/docs/entry?node=": { body: { node: "", file: false, displayName: "Docs", name: "docs" } },
    "GET /v1/aspects/docs/path?node=": { body: [] },
    "GET /v1/aspects/docs/children?node=&limit=1000": { body: [] },
  });
  assert.match(text(v), /wiki-address-invalid|address/i);
  assert.match(location.hash, /a=docs/);
  assert.doesNotMatch(location.hash, /bogus/);
});

test("the node's Markdown file is shown rendered below its body", { skip }, async () => {
  const { v, api } = await open("#p=wiki/main&a=docs&n=o%3A5", {
    "GET /v1/aspects/docs/entry?node=o%3A5": { body: { node: "o:5", file: false, displayName: "Spec", name: "Spec", id: "5" } },
    "GET /v1/aspects/docs/path?node=o%3A5": { body: [] },
    "GET /v1/aspects/docs/children?node=o%3A5&limit=1000": { body: [
      { node: "o:5", file: true, displayName: "spec.md", name: "spec.md" },
      { node: "o:5", file: true, displayName: "notes.md", name: "notes.md" },
      { node: "o:5", file: true, displayName: "a.pdf", name: "a.pdf" }] },
    "GET /v1/aspects/docs/index?node=o%3A5&name=Spec": { body: "Body" },
    "GET /v1/aspects/docs/file?node=o%3A5&name=spec.md": { body: "The main text" },
  });
  assert.match(text(v), /The main text/);
  const files = api.calls.filter((c) => c.path.includes("/file?")).map((c) => c.path);
  assert.deepEqual(files, ["/v1/aspects/docs/file?node=o%3A5&name=spec.md"], "further texts load when opened");
  assert.ok(walk(v).some((e) => e.localName === "details" && text(e).includes("notes.md")));
});

test("a file is offered as a download of type application/octet-stream", { skip }, async () => {
  const blobs = [];
  const orig = URL.createObjectURL, origTimeout = globalThis.setTimeout;
  URL.createObjectURL = (b) => { blobs.push(b); return "blob:x"; };
  // the URL is revoked after a minute; run that at once so the test process need not wait
  globalThis.setTimeout = (f, ms, ...rest) => (ms >= 1000 ? (f(...rest), 0) : origTimeout(f, ms, ...rest));
  globalThis.document.body ??= { append() {} };
  HTMLElement.prototype.click ??= function () {};
  HTMLElement.prototype.remove ??= function () {};
  try {
    const { v } = await open("#p=wiki/main&a=docs&n=o%3A6", {
      "GET /v1/aspects/docs/entry?node=o%3A6": { body: { node: "o:6", file: false, displayName: "F", name: "F", id: "6" } },
      "GET /v1/aspects/docs/path?node=o%3A6": { body: [] },
      "GET /v1/aspects/docs/children?node=o%3A6&limit=1000": { body: [{ node: "o:6", file: true, displayName: "x.html", name: "x.html" }] },
      "GET /v1/aspects/docs/index?node=o%3A6&name=F": { body: "Text" },
      "GET /v1/aspects/docs/file?node=o%3A6&name=x.html": { body: "<script>alert(1)</script>", headers: { "content-type": "text/html" } },
    });
    const btn = walk(v).find((e) => e.localName === "button" && text(e) === "x.html");
    // the fake api has no blob(): give the answer one, as fetch would
    const r0 = v.api;
    v.api = async (p, i) => { const r = await r0(p, i); r.blob ??= async () => new Blob([await r.text()], { type: "text/html" }); return r; };
    btn.onclick?.({}) ?? btn.listeners.click?.forEach((f) => f({}));
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(blobs.length, 1);
    assert.equal(blobs[0].type, "application/octet-stream");
  } finally { URL.createObjectURL = orig; globalThis.setTimeout = origTimeout; }
});

test("another sign-in drops what was seen: types are fetched again", { skip }, async () => {
  const md = '---\n_id: "7"\n_type: ["docs:Page"]\n---\nB';
  const routes = {
    "GET /v1/aspects/docs/entry?node=o%3A7": { body: { node: "o:7", file: false, displayName: "P", name: "P", id: "7" } },
    "GET /v1/aspects/docs/path?node=o%3A7": { body: [] },
    "GET /v1/aspects/docs/children?node=o%3A7&limit=1000": { body: [] },
    "GET /v1/aspects/docs/index?node=o%3A7&name=P": { body: md },
    "GET /v1/types/docs%3APage": { body: { type: { attributes: [] } } },
  };
  const { v, api } = await open("#p=wiki/main&a=docs&n=o%3A7", routes);
  assert.equal(api.calls.filter((c) => c.path.startsWith("/v1/types/")).length, 1);
  const second = fakeApi({ "GET /v1/me": { body: { id: "other", _tenant: { id: "t1" } } }, "GET /v1/aspects": { body: [{ name: "docs" }] }, ...routes });
  v.api = second;
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(second.calls.filter((c) => c.path.startsWith("/v1/types/")).length, 1, "the new sign-in asks itself");
});

test("Markdown files: a folded one loads when opened, a failed one offers to load again, a large one is not shown", { skip }, async () => {
  let fail = true;
  const { v, api } = await open("#p=wiki/main&a=docs&n=o%3A8", {
    "GET /v1/aspects/docs/entry?node=o%3A8": { body: { node: "o:8", file: false, displayName: "S", name: "S", id: "8" } },
    "GET /v1/aspects/docs/path?node=o%3A8": { body: [] },
    "GET /v1/aspects/docs/children?node=o%3A8&limit=1000": { body: [
      { node: "o:8", file: true, displayName: "a.md", name: "a.md" },
      { node: "o:8", file: true, displayName: "b.md", name: "b.md" },
      { node: "o:8", file: true, displayName: "big.md", name: "big.md", size: 2 * 1024 * 1024 }] },
    "GET /v1/aspects/docs/index?node=o%3A8&name=S": { body: "Body" },
    "GET /v1/aspects/docs/file?node=o%3A8&name=a.md": () => (fail ? { status: 500, body: { error_id: "x" } } : { body: "First text" }),
    "GET /v1/aspects/docs/file?node=o%3A8&name=b.md": { body: "Second text" },
  });
  // the first failed: "not loaded" with a button that tries again
  assert.match(text(v), /wiki-part-failed|not loaded/);
  fail = false;
  const first = walk(v).find((e) => e.getAttribute?.("class") === "wiki-text" && text(e).includes("a.md"));
  const again = walk(first).find((e) => e.localName === "button");
  again.onclick?.({}) ?? again.listeners.click?.forEach((f) => f({}));
  for (let i = 0; i < 5; i++) await settle();
  assert.match(text(v), /First text/);
  // the second loads only when opened
  const files = () => api.calls.filter((c) => c.path.includes("/file?")).map((c) => c.path);
  assert.ok(!files().some((p) => p.endsWith("b.md")));
  const d = walk(v).find((e) => e.localName === "details" && text(e).includes("b.md"));
  d.open = true;
  d.dispatchEvent({ type: "toggle" });
  for (let i = 0; i < 5; i++) await settle();
  assert.match(text(v), /Second text/);
  // the large one is never fetched; opening it offers the download
  const big = walk(v).find((e) => e.localName === "details" && text(e).includes("big.md"));
  big.open = true;
  big.dispatchEvent({ type: "toggle" });
  for (let i = 0; i < 5; i++) await settle();
  assert.ok(!files().some((p) => p.endsWith("big.md")));
  assert.match(text(big), /wiki-too-large|too large/);
});

// ---- search and default views ----------------------------------------------------------------
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const rest = async () => { for (let i = 0; i < 10; i++) await settle(); };
const fire = (e, type, ev = {}) => {
  const x = { type, button: 0, prevented: false, preventDefault() { this.prevented = true; }, target: e, ...ev };
  if (typeof e[`on${type}`] === "function") e[`on${type}`](x);
  for (const f of e.listeners[type] ?? []) f(x);
  return x;
};
const byClass = (v, c) => walk(v).filter((e) => (e.getAttribute?.("class") ?? "").split(" ").includes(c));
const byRole = (v, r) => walk(v).find((e) => e.getAttribute?.("role") === r);
const field = (v) => walk(v).find((e) => e.localName === "input");
const button = (v, key) => walk(v).find((e) => e.localName === "button" && text(e) === key);
const type = (v, s) => { field(v).value = s; fire(field(v), "input"); };
const enter = async (v, s) => { field(v).value = s; const ev = fire(byRole(v, "search"), "submit"); await rest(); return ev; };
const S = (q, more = "") => `GET /v1/search?q=${q}&prefix=true&limit=20&views=declared${more}`;
const ID = (n) => `0000000${n}-0000-4000-8000-000000000000`;
const hit = (n, more = {}) => ({ id: ID(n), types: ["docs:Page"], displayName: `Hit ${n}`, snippet: "a **b** c", defaultViews: [{ type: "docs:Page", displayName: `Hit ${n}`, icon: null }], ...more });
const searched = (api) => api.calls.filter((c) => c.path.startsWith("/v1/search"));
/** The page at a node of the view docs; `log` holds what is written to the history. */
async function page(routes = {}, hash = "#p=wiki/main&a=docs&n=o:1", tag = undefined) {
  const log = [];
  history.state = null;
  history.pushState = (s, _t, h) => { log.push(["push", h]); history.state = s; location.hash = h; };
  history.replaceState = (s, _t, h) => { log.push(["replace", h]); history.state = s; location.hash = h; };
  const { v, api } = await open(hash, {
    "GET /v1/aspects/docs/entry?node=o%3A1": { body: { node: "o:1", id: "1", displayName: "Plan", name: "Plan" } },
    "GET /v1/aspects/docs/path?node=o%3A1": { body: [{ node: "g:1", displayName: "Folder", name: "Folder" }, { node: "o:1", displayName: "Plan", name: "Plan" }] },
    "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [] },
    "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: "The plan." },
    "GET /v1/aspects/docs/entry?node=": { body: { node: "", displayName: "Docs", name: "docs" } },
    "GET /v1/aspects/docs/path?node=": { body: [] },
    "GET /v1/aspects/docs/children?node=&limit=1000": { body: [] },
    ...routes,
  }, tag);
  await rest();
  return { v, api, log, main: byClass(v, "wiki-main")[0], region: byClass(v, "wiki-hits")[0], tree: treeOf(v) };
}
const treeOf = (v) => walk(v).find((e) => e.localName === "base-aspect-tree");
/** The tree says that it has moved the address, after a choice in it as after Back and Forward. */
const moved = async (v, h) => { location.hash = h; fire(treeOf(v), "select"); await rest(); };

test("search: typing asks once after the wait, from three characters; the node stays behind the hits", { skip }, async () => {
  const { v, api, log, main, region } = await page({ [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
  const form = byRole(v, "search");
  type(v, "pl"); await pause(200);
  assert.equal(searched(api).length, 0);
  for (const s of ["pla", "plan"]) type(v, s);
  assert.equal(searched(api).length, 0, "not before the wait");
  await pause(200); await rest();
  assert.equal(searched(api).length, 1);
  assert.equal(main.hidden, true); assert.equal(region.hidden, false);
  assert.match(text(region), /wiki-search-one/);
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n=o:1&q=plan"]]);
  assert.equal(byRole(v, "search"), form);
  type(v, "");
  assert.equal(main.hidden, false); assert.equal(region.hidden, true);
  assert.deepEqual(log.at(-1), ["replace", "#p=wiki/main&a=docs&n=o:1"]);
  assert.equal(api.calls.filter((c) => c.path.includes("/entry?")).length, 1, "the node is not loaded again");
  // ending within the wait asks nothing, however it ends
  type(v, "plan"); type(v, ""); await pause(200);
  type(v, "plan"); fire(field(v), "keydown", { key: "Escape" }); await pause(200);
  type(v, "plan"); v.go({ a: "_id", n: "o:9", v: null, q: "" }); await pause(200);
  type(v, "plan"); v.disconnectedCallback(); await pause(200);
  assert.equal(searched(api).length, 1);
});

test("search: one entry in the history per search; Enter at once; Escape empties, then leaves", { skip }, async () => {
  const { v, log, main } = await page({ [S("a")]: { body: { hits: [], total: 0 } }, [S("ab")]: { body: { hits: [hit(1)], total: 1 } } });
  assert.equal((await enter(v, "a")).prevented, true);
  const status = byRole(v, "status");
  assert.equal(status, byClass(v, "wiki-hit-count")[0]);
  await enter(v, "ab");
  assert.deepEqual(log.map(([k]) => k), ["push", "replace"]);
  assert.equal(byRole(v, "status"), status, "the line that is announced stays the same element");
  let left = 0; field(v).blur = () => { left++; };
  fire(field(v), "keydown", { key: "Escape" });
  assert.equal(field(v).value, ""); assert.equal(main.hidden, false); assert.equal(left, 0);
  assert.equal(location.hash, "#p=wiki/main&a=docs&n=o:1");
  fire(field(v), "keydown", { key: "Escape" });
  assert.equal(left, 1);
  await enter(v, "ab");
  assert.equal(log.at(-1)[0], "push");
});

test("search: hits lead to their node in the view shown, else to their lasting address", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const { v, api, log } = await page({
    [S("plan")]: { body: { hits: [hit(1), hit(2, { truncated: true })], total: 2 } },
    "POST /v1/aspects/docs/locate": async () => { await wait; return { body: { [ID(1)]: [{ node: "g:1" }, { node: "o:1" }], [ID(2)]: null } }; },
  });
  await enter(v, "plan");
  const links = byClass(v, "wiki-hit-list")[0].children.map((li) => walk(li).find((e) => e.localName === "a"));
  assert.deepEqual(links.map((a) => a.getAttribute("href")), [1, 2].map((n) => `#p=wiki/main&a=_id&n=o:${ID(n)}`));
  give(); await rest();
  assert.deepEqual(links.map((a) => a.getAttribute("href")), ["#p=wiki/main&a=docs&n=o:1", `#p=wiki/main&a=_id&n=o:${ID(2)}`]);
  const located = api.calls.filter((c) => c.path.endsWith("/locate"));
  assert.equal(located.length, 1); assert.deepEqual(located[0].body, { ids: [ID(1), ID(2)] });
  assert.deepEqual(walk(v).filter((e) => e.localName === "mark").map(text), ["b", "b"]);
  assert.match(text(v), /wiki-search-truncated/);
  assert.equal(fire(links[0], "click", { ctrlKey: true }).prevented, false);
  // also to the node already shown: the search ends and the step is written
  const before = api.calls.filter((c) => c.path.includes("/entry?")).length;
  fire(links[0], "click"); await rest();
  assert.deepEqual(log.at(-1), ["push", "#p=wiki/main&a=docs&n=o:1"]);
  assert.equal(field(v).value, ""); assert.equal(byClass(v, "wiki-hits")[0].hidden, true);
  assert.equal(api.calls.filter((c) => c.path.includes("/entry?")).length, before + 1);
});

test("search: a hit the view does not show leads to its lasting address, whatever locate answers", { skip }, async () => {
  const views = { "GET /v1/aspects": { body: [{ name: "docs", displayName: "Docs", entry: "x:Page" }, { name: "_id", builtin: true }] } };
  const located = (...types) => ({ body: Object.fromEntries(types.map((type, i) => [ID(i + 1), [{ node: `o:${i + 1}`, type }]])) });
  const hrefs = async (routes) => {
    const { v, api } = await page({ [S("plan")]: { body: { hits: [hit(1), hit(2)], total: 2 } }, ...views, ...routes });
    await enter(v, "plan"); await rest();
    // the same words again: the types are known by then
    v.go({ a: "docs", n: "o:1", v: null, q: "" }); await rest();
    await enter(v, "plan"); await rest();
    return [byClass(v, "wiki-hit-list")[0].children.map((li) => walk(li).find((e) => e.localName === "a").getAttribute("href")), api.calls.filter((c) => c.path === "/v1/types").length];
  };
  const own = (n) => `#p=wiki/main&a=docs&n=o:${n}`, lasting = (n) => `#p=wiki/main&a=_id&n=o:${ID(n)}`;
  const types = { body: [{ type: "x:Essay", extends: "x:Page" }, { type: "x:Note", extends: null }] };
  assert.deepEqual(await hrefs({ "POST /v1/aspects/docs/locate": located("x:Note", "x:Essay"), "GET /v1/types": types }), [[lasting(1), own(2)], 1]);
  assert.deepEqual(await hrefs({ "POST /v1/aspects/docs/locate": located("x:Page", "x:Page") }), [[own(1), own(2)], 0], "no doubt, no question");
  // what cannot be told leads where the object is shown for certain
  assert.deepEqual((await hrefs({ "POST /v1/aspects/docs/locate": located("x:Note", "x:Page"), "GET /v1/types": { status: 500, body: {} } }))[0], [lasting(1), own(2)]);
  assert.deepEqual((await hrefs({ "POST /v1/aspects/docs/locate": located("x:Page", "x:Page"), "GET /v1/aspects": { status: 500, body: {} } }))[0], [lasting(1), lasting(2)]);
});

test("another sign-in: a list of views asked for before it is not kept", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const { v } = await open("#p=wiki/main&q=plan", { "GET /v1/aspects": async () => { await wait; return { body: [{ name: "old", displayName: "Old view" }] }; }, [S("plan")]: { body: { hits: [], total: 0 } } });
  v.api = fakeApi({ "GET /v1/me": { body: { id: "other", _tenant: { id: "t1" } } }, "GET /v1/aspects": { body: [{ name: "new", displayName: "New view" }] }, [S("plan")]: { body: { hits: [], total: 0 } } });
  await rest();
  assert.equal(location.hash, "#p=wiki/main&a=new&n=&q=plan");
  give(); await rest();
  assert.equal(location.hash, "#p=wiki/main&a=new&n=&q=plan");
  // a start of the present sign-in picks from its own list
  await moved(v, "#p=wiki/main");
  assert.equal(location.hash, "#p=wiki/main&a=new&n=");
});

test("search: an address with q asks at once and loads the node only when the search ends", { skip }, async () => {
  const { v, api, log, main } = await page({ [S("pl", "&all=true")]: { body: { hits: [hit(1)], total: 1 } } }, "#p=wiki/main&a=docs&n=o:1&q=pl&all=1");
  assert.equal(field(v).value, "pl"); assert.equal(searched(api).length, 1);
  assert.deepEqual(log, []);
  assert.ok(!api.calls.some((c) => c.path.includes("/entry?")));
  assert.equal(treeOf(v).met, "#p=wiki/main&a=docs&n=o:1&q=pl&all=1");
  assert.match(text(v), /wiki-search-in-all/);
  type(v, ""); await rest();
  assert.equal(main.hidden, false); assert.match(text(main), /The plan\./);
  // without a view one is chosen, and the search stays
  const second = await page({ [S("pl")]: { body: { hits: [], total: 0 } } }, "#p=wiki/main&q=pl");
  assert.deepEqual([second.log, second.tree.met, searched(second.api).length], [[["replace", "#p=wiki/main&a=docs&n=&q=pl"]], "#p=wiki/main&a=docs&n=&q=pl", 1]);
  type(second.v, ""); await rest();
  assert.equal(location.hash, "#p=wiki/main&a=docs&n=");
});

test("search: a newer request gives up the older one, whose answer or failure shows nothing", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const { v, api, region } = await page({
    [S("first")]: { body: { hits: [hit(1)], total: 21 }, headers: { "i3cm-next": "m1" } },
    [S("slow")]: async () => { await wait; return { body: { hits: [hit(2)], total: 1 } }; },
    [S("broken")]: async () => { await wait; return { status: 500, body: {} }; },
    [S("last")]: { body: { hits: [hit(3)], total: 1 } },
  });
  await enter(v, "first");
  const signals = [];
  const wrapped = (p, init) => {
    if (!p.startsWith("/v1/search")) return api(p, init);
    signals.push(init.signal);
    if (p.includes("q=gone")) return new Promise((_, no) => init.signal.addEventListener("abort", () => no(Object.assign(new Error("x"), { name: "NetworkError" }))));
    return api(p, init);
  };
  v.__frame.api = wrapped; v.update();
  assert.equal(byClass(region, "wiki-hit-list")[0].children.length, 0, "another api empties the list");
  await rest();
  assert.match(text(region), /Hit 1/, "and asks again with the new one");
  await enter(v, "slow");
  assert.match(text(region), /Hit 1/, "the old hits stay until the answer");
  assert.equal(button(v, "wiki-search-more"), undefined);
  assert.equal(region.getAttribute("aria-busy"), "true");
  await enter(v, "gone");
  await enter(v, "slow");
  assert.equal(byRole(region, "alert"), undefined, "a request given up says nothing");
  assert.match(text(region), /Hit 1/);
  await enter(v, "broken");
  await enter(v, "last");
  assert.deepEqual(signals.map((s) => s.aborted), [true, true, true, true, true, false]);
  give(); await rest();
  assert.equal(byRole(region, "alert"), undefined, "nor does a late failure");
  assert.match(text(region), /Hit 3/); assert.doesNotMatch(text(region), /Hit 2|offline/);
  assert.equal(region.getAttribute("aria-busy"), "false");
});

test("search: further pages are added, none twice; a failed page keeps the hits and the button", { skip }, async () => {
  let fail = { status: 500, body: { error_id: "x" } };
  const { v, api, region } = await page({
    [S("plan")]: { body: { hits: [hit(1), hit(2)], total: 3 }, headers: { "i3cm-next": "m1" } },
    [S("plan", "&after=m1")]: () => fail ?? { body: { hits: [hit(2), hit(3)], total: 3 } },
  });
  await enter(v, "plan");
  const list = byClass(v, "wiki-hit-list")[0];
  const more = async () => { fire(button(v, "wiki-search-more"), "click"); await rest(); };
  await more();
  assert.equal(list.children.length, 2); assert.match(text(byRole(region, "alert")), /wiki-error-server/); assert.ok(button(v, "wiki-search-more"));
  fail = { status: 400, body: { error_id: "search.bad_cursor", description: "Bad marker." } };
  await more();
  assert.match(text(byRole(region, "alert")), /Bad marker\./); assert.equal(button(v, "wiki-search-more"), undefined);
  fire(button(v, "wiki-search-again"), "click"); await rest();
  fail = null;
  await more();
  assert.deepEqual(list.children.map((li) => text(walk(li).find((e) => e.localName === "a"))), ["Hit 1", "Hit 2", "Hit 3"]);
  assert.equal(button(v, "wiki-search-more"), undefined);
  assert.equal(searched(api).length, 5);
});

test("search: no hits offers all types; errors stand in place of the hits", { skip }, async () => {
  let ok = false;
  const { v, api, region } = await page({
    [S("none")]: { body: { hits: [], total: 0, complete: false, progress: 5 } },
    [S("none", "&all=true")]: { body: { hits: [hit(1, { defaultViews: [] })], total: 1 } },
    [S("many")]: { status: 400, body: { error_id: "search.too_many_terms", description: "Too many words.", hint: "Use fewer." } },
    [S("off")]: () => (ok ? { body: { hits: [hit(2)], total: 1 } } : { status: 503, body: { error_id: "search.unavailable" } }),
  });
  await enter(v, "none");
  assert.match(text(region), /note-building.*wiki-search-none.*only-views/);
  fire(button(v, "wiki-search-all"), "click"); await rest();
  assert.match(location.hash, /&q=none&all=1$/); assert.match(text(region), /Hit 1/);
  assert.equal(button(v, "wiki-search-all"), undefined);
  await enter(v, "many");
  assert.doesNotMatch(location.hash, /all=1/);
  assert.match(text(byRole(region, "alert")), /Too many words\..*Use fewer\./); assert.doesNotMatch(text(region), /Hit 1/);
  assert.equal(button(v, "wiki-search-again"), undefined); assert.equal(field(v).value, "many");
  await enter(v, "off");
  ok = true; fire(button(v, "wiki-search-again"), "click"); await rest();
  assert.match(text(region), /Hit 2/); assert.equal(byRole(region, "alert"), undefined);
  assert.equal(searched(api).length, 5);
  assert.equal(byClass(v, "wiki-alert").length, 0);
});

const FRONT = '---\n_id: "1"\n_type: ["mail:Mail", "docs:Doc"]\n_version: 4\n---\nBody';
test("default views make the top line of the object view; the types without one stay", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const icon = "/v1/ui/modules/mail/icons/mail.svg";
  const { v, api } = await page({
    "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT },
    "GET /v1/objects/1/default-views": async () => { await wait; return { body: { id: "1", entries: [{ type: "mail:Mail", displayName: "Offer", icon, description: "From **B**",
      fields: [{ label: "Sender", value: "<b>B</b>" }], views: [{ label: "Threads", aspect: "mail:threads", href: "#a=mail:threads&n=o:1" }] }] } }; },
  });
  assert.equal(byClass(v, "wiki-object").length, 0, "not before the answer");
  give(); await rest();
  const [toggle] = byClass(v, "wiki-object-head")[0].children;
  assert.match(text(toggle), /Offermail:Maildocs:Doc/);
  assert.deepEqual(byClass(toggle, "wiki-icon").map((e) => [e.getAttribute("class"), e.getAttribute("aria-hidden")]), [["wiki-icon", "true"]]);
  assert.equal(byClass(toggle, "wiki-versions-button").length, 0);
  const body = byClass(v, "wiki-object-body")[0];
  assert.match(text(body), /From \*\*B\*\*Sender<b>B<\/b>wiki-open-in-appThreads/);
  assert.deepEqual(walk(body).filter((e) => ["dl", "dt", "dd"].includes(e.localName)).map((e) => e.localName), ["dl", "dt", "dd"]);
  assert.equal(walk(body).find((e) => e.localName === "a").getAttribute("href"), "#a=mail:threads&n=o:1");
  assert.ok(!walk(v).some((e) => ["svg", "img", "object", "iframe", "use"].includes(e.localName)));
  assert.ok(!api.calls.some((c) => c.path.includes("/icons/")));
});

test("without default views, or when they fail, the line shows name and types; none for a version", { skip }, async () => {
  for (const answer of [{ body: { entries: [] } }, { status: 404, body: {} }, { status: 500, body: {} }]) {
    const { v } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT }, "GET /v1/objects/1/default-views": answer });
    assert.match(text(byClass(v, "wiki-object-head")[0]), /^Planmail:Maildocs:Doc/);
    assert.doesNotMatch(text(v), /wiki-part-failed|wiki-error/);
  }
  const { api } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan&at=4": { body: FRONT } }, "#p=wiki/main&a=docs&n=o:1&v=4");
  assert.ok(!api.calls.some((c) => c.path.endsWith("/default-views")));
});

test("a frozen object says so in the first line, with and without default views; a failure and a version do not", { skip }, async () => {
  const index = { "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT } }, line = (v) => text(byClass(v, "wiki-object-head")[0].children[0]);
  const own = { body: { entries: [{ type: "mail:Mail", displayName: "Offer" }] } };
  for (const views of [own, { status: 500, body: {} }]) {
    const { v } = await page({ ...index, "GET /v1/objects/1/default-views": views, "GET /v1/objects/1": { body: { id: "1", frozen: true, frozenVersion: 4 } } });
    assert.match(line(v), /wiki-version 4wiki-frozenwiki-object-view/);
  }
  for (const answer of [{ body: { id: "1", frozen: false } }, { body: { id: "1" } }, { body: { id: "1", frozen: "true" } }, { status: 500, body: {} }]) {
    const { v } = await page({ ...index, "GET /v1/objects/1/default-views": own, "GET /v1/objects/1": answer });
    assert.match(line(v), /wiki-version 4wiki-object-view/);
    assert.doesNotMatch(text(v), /wiki-frozen|wiki-part-failed|wiki-error/);
  }
  const { v, api } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan&at=4": { body: FRONT }, "GET /v1/objects/1": { body: { id: "1", frozen: true } } }, "#p=wiki/main&a=docs&n=o:1&v=4");
  assert.equal(byClass(v, "wiki-object").length, 1);
  assert.ok(!api.calls.some((c) => c.path === "/v1/objects/1"));
  assert.doesNotMatch(text(v), /wiki-frozen/);
});

test("an object can be opened in the application, by the frame's own address", { skip }, async () => {
  const uuid = "6F1C0000-0000-4000-8000-000000000001", href = `#a=_id&n=o:${uuid.toLowerCase()}`;
  const index = (id) => ({ body: `---\n_id: "${id}"\n_type: ["docs:Page"]\n_version: 4\n---\nBody` });
  const at = "GET /v1/aspects/docs/index?node=o%3A1&name=Plan", opens = (v) => walk(v).filter((e) => e.localName === "a" && text(e) === "wiki-open-object");
  const { v } = await page({ [at]: index(uuid) });
  const [link] = opens(v);
  assert.equal(link.getAttribute("href"), href); assert.equal(link.getAttribute("target"), null);
  assert.deepEqual(link.parentNode.children.filter((e) => typeof e === "object").map(text), [uuid, "wiki-copy", "wiki-open-object"]);
  const click = fire(link, "click");
  assert.equal(click.prevented, false, "the click is the browser's");
  // an earlier version leads to the object of today
  const old = await page({ [`${at}&at=4`]: index(uuid) }, "#p=wiki/main&a=docs&n=o:1&v=4");
  assert.deepEqual(opens(old.v).map((a) => a.getAttribute("href")), [href]);
  // the start page of a view is an object
  const root = { "GET /v1/aspects/docs/children?node=&limit=1000": { body: [{ node: "o:i", id: "i", name: "_index" }] }, "GET /v1/aspects/docs/index?node=o%3Ai&name=_index": index(uuid) };
  assert.equal(opens((await page(root, "#p=wiki/main&a=docs")).v).length, 1);

  const none = async (...given) => { const { v } = await page(...given); assert.equal(opens(v).length, 0); assert.equal(byClass(v, "wiki-alert").length, 0); return v; };
  for (const node of ["g:1", "f:1:files"]) {
    const n = encodeURIComponent(node);
    await none({ [`GET /v1/aspects/docs/entry?node=${n}`]: { body: { node, displayName: "Folder", name: "Folder" } }, [`GET /v1/aspects/docs/path?node=${n}`]: { body: [] },
      [`GET /v1/aspects/docs/children?node=${n}&limit=1000`]: { body: [] } }, `#p=wiki/main&a=docs&n=${node}`);
  }
  await none({}, "#p=wiki/main&a=docs");
  await none({ [at]: index(uuid), "GET /v1/aspects/docs/entry?node=o%3A1": { body: { node: "o:1", id: uuid, name: "Plan", pinned: true } } });
  assert.equal(byClass(await none({ [at]: index("no-uuid") }), "wiki-object").length, 1);
  // a frame without the function
  const { WikiViewer } = await import("../../i3cm/ui/wiki.ts?old-frame");
  customElements.define("wiki-old-frame", WikiViewer);
  assert.equal(byClass(await none({ [at]: index(uuid) }, undefined, "wiki-old-frame"), "wiki-object").length, 1);
});

// the object bbbb as the frozen object aaaa shows it
const PINNED = { at: "p%3Aaaaa%3Abbbb", hash: "#p=wiki/main&a=docs&n=p:aaaa:bbbb",
  entry: { node: "p:aaaa:bbbb", id: "bbbb", displayName: "Paper as frozen", name: "Paper as frozen", type: "docs:Page", pinned: true, at: 9, via: "aaaa", end: "concerns" } };
const pinnedRoutes = (more = {}, crumbs = [{ node: "g:1", displayName: "Folder" }, { node: "o:aaaa", id: "aaaa", displayName: "Frozen task" }, PINNED.entry]) => ({
  [`GET /v1/aspects/docs/entry?node=${PINNED.at}`]: { body: { ...PINNED.entry, ...more } }, [`GET /v1/aspects/docs/path?node=${PINNED.at}`]: { body: crumbs },
  [`GET /v1/aspects/docs/children?node=${PINNED.at}&limit=1000`]: { body: [] },
  [`GET /v1/aspects/docs/index?node=${PINNED.at}&name=Paper%20as%20frozen`]: { body: '---\n_id: "bbbb"\n_type: ["docs:Page"]\n_version: 7\ntitle: "Paper as frozen"\n---\nText' },
  "GET /v1/objects/bbbb": { body: { id: "bbbb", frozen: true } }, "GET /v1/objects/bbbb/default-views": { body: { entries: [{ type: "docs:Page", displayName: "Paper of today" }] } } });
const ofToday = (api) => api.calls.filter((c) => c.path.startsWith("/v1/objects/")).map((c) => `${c.method} ${c.path}`);

test("below a frozen object: a node in its state then says so and shows nothing of today", { skip }, async () => {
  const { at, hash, entry } = PINNED, routes = pinnedRoutes;
  const { v, api } = await page(routes(), hash);
  const band = byClass(v, "wiki-band");
  assert.equal(band.length, 1);
  assert.match(text(band[0]), /^wiki-pinned-band — wiki-pinned-current$/);
  const link = walk(band[0]).find((e) => e.localName === "a");
  assert.equal(link.getAttribute("href"), "#p=wiki/main&a=_id&n=o:bbbb");
  assert.match(text(byClass(v, "wiki-object-head")[0]), /Paper as frozen.*wiki-version 7/);
  assert.doesNotMatch(text(v), /Paper of today|wiki-frozen/);
  assert.equal(byClass(v, "wiki-versions-button").length, 0);
  assert.deepEqual(ofToday(api), ["GET /v1/objects/bbbb"], "only whether it can be read today");
  // a version in the address belongs to the object of today: it goes, and nobody asks for it
  const old = await page(routes(), `${hash}&v=3`);
  assert.equal(byClass(old.v, "wiki-band").length, 1);
  assert.match(text(byClass(old.v, "wiki-object-head")[0]), /wiki-version 7/);
  assert.deepEqual(ofToday(old.api), ["GET /v1/objects/bbbb"]);
  assert.ok(!old.api.calls.some((c) => c.path.includes("&at=")));
  assert.deepEqual(old.log, [["replace", "#p=wiki/main&a=docs&n=p:aaaa:bbbb"]]);
  // the frozen object is not on the path, or there is none
  for (const crumbs of [[entry], null]) {
    const r = routes({}, crumbs);
    if (!crumbs) r[`GET /v1/aspects/docs/path?node=${at}`] = { status: 500, body: {} };
    assert.match(text(byClass((await page(r, hash)).v, "wiki-band")[0]), /^wiki-pinned-band-unnamed — wiki-pinned-current$/);
  }
  // only what the kernel says counts, not how the id of the node looks
  const plain = await page(routes({ pinned: undefined }), hash);
  assert.equal(byClass(plain.v, "wiki-band").length, 0);
  assert.equal(byClass(plain.v, "wiki-versions-button").length, 1);
  assert.match(text(plain.v), /Paper of today/);
});

test("below a frozen object: a target deleted since keeps its state then, its id is no link, its own address is not found", { skip }, async () => {
  const routes = { ...pinnedRoutes(), "GET /v1/objects/bbbb": { status: 404, body: { error_id: "object.not_found" } }, "GET /v1/aspects/docs/children?node=f%3Aaaaa%3Aconcerns&limit=1000": { body: [PINNED.entry] },
    "GET /v1/aspects/docs/entry?node=f%3Aaaaa%3Aconcerns": { body: { node: "f:aaaa:concerns", displayName: "concerns", name: "concerns" } }, "GET /v1/aspects/docs/path?node=f%3Aaaaa%3Aconcerns": { body: [] },
    // listed before, so asked with its name
    [`GET /v1/aspects/docs/entry?node=${PINNED.at}&name=Paper%20as%20frozen`]: { body: PINNED.entry } };
  const { v } = await page(routes, "#p=wiki/main&a=docs&n=f:aaaa:concerns");
  await moved(v, PINNED.hash);
  assert.equal(text(byClass(v, "wiki-band")[0]), "wiki-pinned-band — wiki-pinned-unavailable");
  assert.equal(walk(byClass(v, "wiki-band")[0]).filter((e) => e.localName === "a").length, 0);
  assert.match(text(byClass(v, "wiki-object")[0]), /titlePaper as frozen/);
  assert.equal(byClass(v, "wiki-alert").length, 0);
  const id = walk(v).find((e) => e.localName === "code" && text(e) === "bbbb").parentNode;
  assert.deepEqual(id.children.filter((e) => typeof e === "object").map((e) => [e.localName, text(e)]), [["code", "bbbb"], ["button", "wiki-copy"]]);
  v.go({ a: "_id", n: "o:bbbb", v: null, q: "" }); await rest();
  assert.equal(text(byClass(v, "wiki-main")[0]), "wiki-not-found");
});

test("below a frozen object: the link to the current state stays unless the kernel says it cannot be read", { skip }, async () => {
  const views = (api) => api.calls.filter((c) => c.path === "/v1/aspects").length;
  const away = async (v) => { v.go({ a: "docs", n: "", v: null, q: "" }); await rest(); };
  /** The page with the answer held back; `answer` gives it. */
  const held = async (answer) => {
    let give; const wait = new Promise((r) => { give = r; });
    const p = await page({ ...pinnedRoutes(), "GET /v1/objects/bbbb": async () => { await wait; if (answer instanceof Error) throw answer; return answer; } }, PINNED.hash);
    const band = byClass(p.v, "wiki-band")[0];
    // all of the node is there before the answer
    assert.equal(text(band), "wiki-pinned-band — wiki-pinned-current");
    assert.match(text(p.main), /Paper as frozen.*Text/);
    const status = walk(band).filter((e) => e.getAttribute("role") === "status");
    assert.deepEqual([band.getAttribute("role"), status.map(text)], [null, ["wiki-pinned-band"]]);
    return { ...p, band, answer: async () => { give(); await rest(); } };
  };
  const gone = { status: 404, body: { error_id: "object.not_found" } }, link = "wiki-pinned-band — wiki-pinned-current", none = "wiki-pinned-band — wiki-pinned-unavailable";
  for (const [answer, shown] of [[{ body: {} }, link], [{ body: "no JSON" }, link], [{ status: 429, body: {} }, link], [{ status: 500, body: {} }, link], [{ status: 400, body: { error_id: "aspect.bad_node" } }, link],
    [new TypeError("Failed to fetch"), link], [{ status: 403, body: {} }, none], [gone, none], [{ status: 401, body: {} }, link]]) {
    const p = await held(answer), before = views(p.api);
    await p.answer();
    assert.equal(text(p.band), shown);
    assert.deepEqual(ofToday(p.api), ["GET /v1/objects/bbbb"], "asked once");
    assert.equal(byClass(p.v, "wiki-alert").length, 0); assert.doesNotMatch(text(p.v), /wiki-part-failed/);
    await away(p.v);
    assert.equal(views(p.api), before + (answer.status === 401 ? 1 : 0), "only a 401 drops what is kept");
  }
  // whoever stands on the link goes on to the text, nobody else is moved
  for (const on of [true, false]) {
    const p = await held(gone), focus = HTMLElement.prototype.focus, seen = [];
    HTMLElement.prototype.focus = function () { seen.push([text(this), this.getAttribute("tabindex")]); };
    document.activeElement = on ? walk(p.band).find((e) => e.localName === "a") : p.v;
    await p.answer();
    HTMLElement.prototype.focus = focus; delete document.activeElement;
    assert.deepEqual(seen, on ? [["wiki-pinned-unavailable", "-1"]] : []);
  }
  // an answer that comes too late changes nothing, a 401 neither
  for (const answer of [gone, { status: 401, body: {} }]) for (const [what, end] of Object.entries({
    step: away,
    "another sign-in": async (v) => { v.api = fakeApi({ "GET /v1/aspects": { body: [{ name: "docs" }] }, ...pinnedRoutes() }); await rest(); },
    removed: async (v) => { v.isConnected = false; },
  })) {
    const p = await held(answer);
    await end(p.v);
    const api = p.v.__frame.api, before = views(api);
    await p.answer();
    assert.equal(text(p.band), link, what);
    p.v.isConnected = true; await away(p.v); p.v.go({ a: "docs", n: "g:1", v: null, q: "" }); await rest();
    assert.equal(views(api), before, what);
  }
  // an entry without an id has neither link nor question
  const plain = await page(pinnedRoutes({ id: undefined }), PINNED.hash);
  assert.equal(text(byClass(plain.v, "wiki-band")[0]), "wiki-pinned-band");
  assert.deepEqual(ofToday(plain.api), []);
});

/** A click on a link of the body; the frame's renderer, which makes these links, needs a real DOM. */
const follow = async (v, target) => {
  const a = document.createElement("a");
  a.setAttribute("href", `#link:${encodeURIComponent(target)}`);
  fire(byClass(v, "wiki-body")[0], "click", { target: { closest: () => a } }); await rest();
};

test("the requests of each kind of node and step, in their order", { skip }, async () => {
  const kids = Array.from({ length: 20 }, (_, i) => ({ node: `o:k${i}`, id: `k${i}`, displayName: `Kid ${i}`, name: `Kid ${i}` }));
  const start = ["GET /v1/aspects", "GET /v1/aspects/docs/entry?node=o%3A1", "GET /v1/aspects/docs/path?node=o%3A1", "GET /v1/aspects/docs/index?node=o%3A1&name=Plan", "GET /v1/aspects/docs/children?node=o%3A1&limit=1000"];
  const listed = "GET /v1/aspects/docs/children?node=o%3A1&limit=1000", root = "GET /v1/aspects/docs/children?node=&limit=1000";
  const next = (m) => ({ headers: { "i3cm-next": m } });
  /** What is asked after the page is there. */
  const asked = async (routes, step = async () => {}, hash = undefined, from = 0) => {
    const { v, api } = await page(routes, hash);
    const n = from ?? api.calls.length;
    await step(v);
    return api.calls.slice(n).map((c) => `${c.method} ${c.path}${c.body ? ` ${JSON.stringify(c.body)}` : ""}`);
  };
  const then = (routes, step) => asked(routes, step, undefined, null);
  assert.deepEqual(await asked({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: '---\n_id: "1"\n_type: ["docs:Page"]\n_room: "r"\n---\nBody' } }),
    [...start, "GET /v1/types/docs%3APage", "GET /v1/rooms/r/path", "GET /v1/objects/1/default-views", "GET /v1/objects/1", "GET /v1/me"], "an object");
  assert.deepEqual(await asked({ "GET /v1/aspects/docs/entry?node=f%3A1%3Afiles": { body: { node: "f:1:files", displayName: "files", name: "files" } } }, undefined, "#p=wiki/main&a=docs&n=f:1:files"),
    ["GET /v1/aspects", "GET /v1/aspects/docs/entry?node=f%3A1%3Afiles", "GET /v1/aspects/docs/path?node=f%3A1%3Afiles", "GET /v1/aspects/docs/children?node=f%3A1%3Afiles&limit=1000"], "a folder");
  assert.deepEqual(await asked({ [root]: { body: [{ node: "o:i", id: "i", name: "_index" }] }, "GET /v1/aspects/docs/index?node=o%3Ai&name=_index": { body: "Welcome." } }, undefined, "#p=wiki/main&a=docs"),
    ["GET /v1/aspects", "GET /v1/aspects/docs/entry?node=", "GET /v1/aspects/docs/path?node=", root, "GET /v1/aspects/docs/index?node=o%3Ai&name=_index"], "the root with its start page");
  assert.deepEqual(await asked(pinnedRoutes(), undefined, PINNED.hash),
    ["GET /v1/aspects", `GET /v1/aspects/docs/entry?node=${PINNED.at}`, `GET /v1/aspects/docs/path?node=${PINNED.at}`, `GET /v1/aspects/docs/index?node=${PINNED.at}&name=Paper%20as%20frozen`,
      `GET /v1/aspects/docs/children?node=${PINNED.at}&limit=1000`, "GET /v1/objects/bbbb", "GET /v1/types/docs%3APage", "GET /v1/me"], "below a frozen object");
  assert.deepEqual(await asked({ [listed]: { body: kids, ...next("o:k19#a/b") }, [`${listed}&after=o%3Ak19%23a%2Fb`]: { body: [] } }), [...start, `${listed}&after=o%3Ak19%23a%2Fb`], "a second page of children");
  // a node listed before is asked for by its name in paths
  const named = { [listed]: { body: [{ node: "o:2", id: "2", name: "Plan", pathName: "Plan ~2" }] }, "GET /v1/aspects/docs/entry?node=o%3A2&name=Plan%20~2": { body: { node: "o:2", id: "2", name: "Plan", pathName: "Plan ~2" } } };
  assert.deepEqual(await then(named, async (v) => { v.go({ a: "docs", n: "o:2", v: 3, q: "" }); await rest(); }),
    ["GET /v1/aspects/docs/entry?node=o%3A2&name=Plan%20~2", "GET /v1/aspects/docs/path?node=o%3A2", "GET /v1/aspects/docs/index?node=o%3A2&name=Plan%20~2&at=3", "GET /v1/aspects/docs/children?node=o%3A2&limit=1000"], "a node listed before, at a version");
  assert.deepEqual((await then({}, (v) => follow(v, `/_id/${ID(1)}`)))[0], `POST /v1/aspects/docs/locate {"ids":["${ID(1)}"]}`, "a link by id");
  const folder = "GET /v1/aspects/docs/children?node=g%3A9&limit=1000";
  assert.deepEqual((await then({ [root]: { body: [{ node: "g:9", name: "Folder" }] }, [folder]: { body: [{ node: "o:2", id: "2", name: "x" }] } }, (v) => follow(v, "/Folder/x"))).slice(0, 3),
    [root, folder, "GET /v1/aspects/docs/entry?node=o%3A2&name=x"], "a link by path");
  const files = { [listed]: { body: [{ node: "o:1", id: "1", file: true, name: "a b.md" }, { node: "o:1", id: "1", file: true, name: "c.pdf", displayName: "c.pdf" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=a%20b.md": { body: "Text" } };
  assert.deepEqual(await asked(files, async (v) => { fire(button(v, "c.pdf"), "click"); await rest(); }),
    [...start, "GET /v1/aspects/docs/file?node=o%3A1&name=a%20b.md", "GET /v1/aspects/docs/file?node=o%3A1&name=c.pdf"], "files");
  assert.deepEqual(await then({ [S("plan")]: { body: { hits: [hit(1), hit(2)], total: 2 } } }, (v) => enter(v, "plan")),
    [S("plan"), `POST /v1/aspects/docs/locate {"ids":["${ID(1)}","${ID(2)}"]}`], "hits");
});

test("a node of the address goes to the kernel as it is", { skip }, async () => {
  for (const n of ["x".repeat(2000), "g:a/b/c", "50%", "a%2Fb", "%zz", "a+b", "two words", "a&b=c", "a#b?c", "Übergröße", "📎"]) {
    const { api } = await page({ [`GET /v1/aspects/docs/entry?node=${encodeURIComponent(n)}`]: { body: { node: n, id: "1", name: "Plan" } } }, `#p=wiki/main&a=docs&n=${encodeURIComponent(n)}`);
    const nodes = api.calls.filter((c) => c.path.startsWith("/v1/aspects/docs/")).map((c) => new URL(c.path, "http://x").searchParams.get("node"));
    assert.deepEqual(nodes, [n, n, n, n], n);
  }
});

test("a node that finishes loading leaves the focus in the search field", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const { v } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": async () => { await wait; return { body: "The plan." }; } });
  const P = HTMLElement.prototype, focus = P.focus;
  const seen = []; P.focus = function () { seen.push(this.localName); };
  document.activeElement = field(v);
  give(); await rest();
  P.focus = focus; delete document.activeElement;
  assert.match(text(v), /The plan\./);
  assert.deepEqual(seen, []);
});

test("search: the form has a label and limits, and stays the same element while nodes load", { skip }, async () => {
  const { v } = await page();
  const form = byRole(v, "search");
  assert.equal(form.getAttribute("aria-label"), "wiki-search");
  const label = form.children.find((e) => e.localName === "label");
  assert.match(text(label), /wiki-search/); assert.ok(label.children.includes(field(v)));
  assert.deepEqual(["type", "maxlength", "autocomplete"].map((k) => field(v).getAttribute(k)), ["search", "1024", "off"]);
  v.go({ a: "docs", n: "", v: null, q: "" }); await rest();
  assert.equal(byRole(v, "search"), form);
});

test("search: hits without an icon keep an empty place; no locate under _id, and a failed one changes nothing", { skip }, async () => {
  const routes = { [S("plan")]: { body: { hits: [hit(1)], total: 1 } }, "POST /v1/aspects/docs/locate": { status: 500, body: {} } };
  const first = await page(routes, "#p=wiki/main&a=docs&n=o:1&q=plan");
  const link = (v) => walk(byClass(v, "wiki-hit-list")[0]).find((e) => e.localName === "a").getAttribute("href");
  assert.equal(link(first.v), `#p=wiki/main&a=_id&n=o:${ID(1)}`);
  assert.deepEqual(byClass(first.region, "wiki-icon").map((e) => [e.getAttribute("class"), e.getAttribute("aria-hidden")]), [["wiki-icon wiki-icon-none", "true"]]);
  const second = await page(routes, "#p=wiki/main&a=_id&n=o:1&q=plan");
  assert.equal(link(second.v), `#p=wiki/main&a=_id&n=o:${ID(1)}`);
  assert.ok(!second.api.calls.some((c) => c.path.endsWith("/locate")));
});

test("search: a late locate answer does not touch the hits of a newer search", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  let n = 0;
  const { v } = await page({
    [S("one")]: { body: { hits: [hit(1)], total: 1 } }, [S("two")]: { body: { hits: [hit(1)], total: 1 } },
    "POST /v1/aspects/docs/locate": async () => { if (n++) return { body: {} }; await wait; return { body: { [ID(1)]: [{ node: "o:old" }] } }; },
  });
  await enter(v, "one");
  const old = walk(byClass(v, "wiki-hit-list")[0]).find((e) => e.localName === "a");
  await enter(v, "two");
  give(); await rest();
  assert.match(old.getAttribute("href"), /a=_id/);
  assert.match(walk(byClass(v, "wiki-hit-list")[0]).find((e) => e.localName === "a").getAttribute("href"), /a=_id/);
});

test("search: Back and Forward pass the node, the hits and an opened hit", { skip }, async () => {
  const { v, api, main, region } = await page({ [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
  const entries = () => api.calls.filter((c) => c.path.includes("/entry?")).length;
  await enter(v, "plan");
  await moved(v, "#p=wiki/main&a=docs&n=o:1");
  assert.equal(main.hidden, false); assert.equal(field(v).value, ""); assert.equal(entries(), 1, "the node is still there");
  await moved(v, "#p=wiki/main&a=docs&n=o:1&q=plan");
  assert.equal(region.hidden, false); assert.equal(field(v).value, "plan"); assert.match(text(region), /Hit 1/);
  await moved(v, "#p=wiki/main&a=docs");
  assert.equal(region.hidden, true); assert.equal(entries(), 2);
});

test("search: 404, 429, no connection and an answer that is no JSON are said in place of the hits", { skip }, async () => {
  const { v, api, region } = await page({
    [S("a")]: { status: 404, body: { error_id: "request.unknown_path" } }, [S("b")]: { status: 429, body: {} }, [S("d")]: { body: "<html>" },
  });
  const plain = v.__frame.api;
  v.__frame.api = Object.assign((p, i) => (p.includes("q=c&") ? Promise.reject(new TypeError("x")) : plain(p, i)), { calls: api.calls });
  for (const [q, key, again] of [["a", "search-missing", false], ["b", "error-busy", true], ["c", "error-offline", true], ["d", "error-server", true]]) {
    await enter(v, q);
    assert.match(text(byRole(region, "alert")), new RegExp(`wiki-${key}`), q);
    assert.equal(!!button(v, "wiki-search-again"), again, q);
  }
});

test("another sign-in: neither the hits nor the node behind them stay, and a running request is given up", { skip }, async () => {
  const { v, region, main } = await page({ [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
  await enter(v, "plan");
  let signal; const old = v.__frame.api;
  v.__frame.api = (p, i) => { if (p.startsWith("/v1/search")) { signal = i.signal; return new Promise(() => {}); } return old(p, i); };
  await enter(v, "other");
  const asked = [];
  v.api = async (p) => { asked.push(p); throw Object.assign(new Error("no"), { status: 404 }); };
  await rest();
  assert.equal(signal.aborted, true);
  assert.ok(asked.some((p) => p.includes("q=other")));
  assert.doesNotMatch(text(region) + text(main), /Hit 1|The plan/);
  fire(field(v), "keydown", { key: "Escape" }); await rest();
  assert.ok(asked.some((p) => p.includes("/entry?")), "the node is asked for anew");
  assert.doesNotMatch(text(main), /The plan/);
});

test("a page left while it starts does not write its address", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const { v, log } = await page({ "GET /v1/aspects": async () => { await wait; return { body: [{ name: "docs" }] }; }, [S("pl")]: { body: { hits: [], total: 0 } } }, "#p=wiki/main&q=pl");
  v.isConnected = false; v.disconnectedCallback(); location.hash = "#p=other"; log.length = 0;
  give(); await rest();
  assert.deepEqual(log, []); assert.equal(location.hash, "#p=other");
});

test("search: a further page without a new hit leaves the focus in the field", { skip }, async () => {
  const { v } = await page({
    [S("plan")]: { body: { hits: [hit(1)], total: 1 }, headers: { "i3cm-next": "m1" } }, [S("plan", "&after=m1")]: { body: { hits: [hit(1)], total: 1 } },
  });
  await enter(v, "plan");
  let focused = 0; field(v).focus = () => { focused++; };
  fire(button(v, "wiki-search-more"), "click"); await rest();
  assert.equal(button(v, "wiki-search-more"), undefined); assert.equal(focused, 1);
});

test("default views without a view to open say nothing about the application", { skip }, async () => {
  const { v } = await page({
    "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT },
    "GET /v1/objects/1/default-views": { body: { entries: [{ type: "mail:Mail", displayName: "Offer", description: "Text.", views: [{ label: "X", href: "https://x.example" }] }] } },
  });
  assert.match(text(byClass(v, "wiki-object-body")[0]), /Text\./);
  assert.doesNotMatch(text(v), /wiki-open-in-app/);
});
test("a link by name starts at the folder above the node; without the path it is asked for again", { skip }, async () => {
  const kidsOf = (n) => `GET /v1/aspects/docs/children?node=${encodeURIComponent(n)}&limit=1000`;
  const there = { body: [{ node: "o:7", id: "7", name: "x" }] }, entry = { "GET /v1/aspects/docs/entry?node=o%3A7&name=x": { body: { node: "o:7", id: "7", name: "x" } } };
  const asked = async (routes) => { const { v, api } = await page({ ...entry, ...routes }); const n = api.calls.length; await follow(v, "x"); return api.calls.slice(n).map((c) => `${c.method} ${c.path}`).slice(0, 2); };
  assert.deepEqual(await asked({ [kidsOf("g:1")]: there }), [kidsOf("g:1"), "GET /v1/aspects/docs/entry?node=o%3A7&name=x"]);
  assert.deepEqual(await asked({ "GET /v1/aspects/docs/path?node=o%3A1": { status: 500, body: {} }, [kidsOf("")]: there }), ["GET /v1/aspects/docs/path?node=o%3A1"]);
});
test("an earlier version that fails otherwise is reported in the bar", { skip }, async () => {
  const { v, main } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan&at=3": { body: '---\n_id: "1"\n_type: ["docs:Page"]\n_version: 4\n---\nBody' }, "GET /v1/objects/1?at=3": { status: 500, body: {} } }, "#p=wiki/main&a=docs&n=o:1&v=3");
  assert.equal(byClass(v, "wiki-alert").length, 1);
  assert.equal(text(main), "");
});

/** An answer held back until `give`. */
const held = (answer) => { let give; const wait = new Promise((r) => { give = r; }); return { route: async () => { await wait; return answer; }, give: async () => { give(); await rest(); } }; };
const ROOT = { a: "docs", n: "", v: null, q: "" };

test("a node left while its object view or its start page is read asks for nothing further", { skip }, async () => {
  const views = held({ body: { entries: [] } }), files = { body: [{ node: "o:1", id: "1", file: true, name: "a.md" }] };
  const { v, api } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT }, "GET /v1/objects/1/default-views": views.route, "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": files });
  v.go(ROOT); await rest(); await views.give();
  assert.ok(!api.calls.some((c) => c.path.includes("/file?")));
  assert.equal(text(byClass(v, "wiki-main")[0]), "Docswiki-empty");
  const start = held({ body: FRONT });
  const root = await page({ "GET /v1/aspects/docs/children?node=&limit=1000": { body: [{ node: "o:i", id: "i", name: "_index" }] }, "GET /v1/aspects/docs/index?node=o%3Ai&name=_index": start.route }, "#p=wiki/main&a=docs");
  root.v.go({ a: "docs", n: "o:1", v: null, q: "" }); await rest(); await start.give();
  assert.ok(!root.api.calls.some((c) => c.path.startsWith("/v1/types/")));
  assert.match(text(root.main), /The plan\./);
});

test("a link that is resolved after the reader went on leads nowhere", { skip }, async () => {
  const folder = held({ body: [{ node: "o:7", id: "7", name: "x" }] });
  const { v, log } = await page({ "GET /v1/aspects/docs/children?node=g%3A1&limit=1000": folder.route });
  await follow(v, "x");
  v.go(ROOT); await rest(); await folder.give();
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n="]]);
});

test("the text of a Markdown file that comes after the reader went on is dropped", { skip }, async () => {
  const file = held({ body: "Late text" });
  const { v } = await page({ "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [{ node: "o:1", id: "1", file: true, name: "a.md" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": file.route });
  const part = byClass(v, "wiki-text")[0];
  v.go(ROOT); await rest(); await file.give();
  assert.equal(text(part), "a.mdwiki-loading");
});

test("a download answered 401 drops what is kept and says nothing", { skip }, async () => {
  const { v, api } = await page({ "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [{ node: "o:1", id: "1", file: true, name: "c.pdf" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=c.pdf": { status: 401, body: {} } });
  const views = () => api.calls.filter((c) => c.path === "/v1/aspects").length;
  fire(button(v, "c.pdf"), "click"); await rest();
  assert.equal(byClass(v, "wiki-alert").length, 0); assert.equal(views(), 1);
  v.go(ROOT); await rest();
  assert.equal(views(), 2);
});

test("a version chosen in the frame's list is a step to the same node at that version", { skip }, async () => {
  if (!customElements.get("base-version-history")) customElements.define("base-version-history", class extends HTMLElement {});
  const { v, log } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: FRONT } });
  fire(button(v, "wiki-versions"), "click");
  const list = byClass(v, "wiki-versions")[0].children[0];
  assert.deepEqual([list.localName, list.objectId, list.selectOnly], ["base-version-history", "1", true]);
  list.dispatchEvent({ type: "version-open", detail: { version: 3 } }); await rest();
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n=o:1&v=3"]]);
});

test("a node that finishes loading after the page was removed is not put into it", { skip }, async () => {
  const index = held({ body: "The plan." });
  const { v, main } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": index.route });
  v.isConnected = false;
  await index.give();
  assert.equal(text(main), "wiki-loading");
});

/** The page at the node o:1 with links in its body, in a frame whose renderer makes them; `link` finds one by its target. */
async function linked(targets, routes = {}, hash = undefined) {
  if (!customElements.get("wiki-link-frame")) customElements.define("wiki-link-frame", (await import("../../i3cm/ui/wiki.ts?link-frame")).WikiViewer);
  const p = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: targets.map((x) => `[[${x}]]`).join(" ") }, ...routes }, hash, "wiki-link-frame");
  const link = (to) => walk(byClass(p.v, "wiki-body")[0]).find((e) => e.localName === "a" && text(e).startsWith(to));
  const click = async (to, ev = {}) => { const x = fire(byClass(p.v, "wiki-body")[0], "click", { target: { closest: () => link(to) }, ...ev }); await rest(); return x; };
  return { ...p, link, click };
}

test("a link to an object has the lasting address at once; a plain click looks in the view shown first", { skip }, async () => {
  const id = `/_id/${ID(1).replace(/^0/, "A")}`, lasting = `#p=wiki/main&a=_id&n=o:${ID(1).replace(/^0/, "a")}`;
  const files = { "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [{ node: "o:1", id: "1", file: true, name: "a.md" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": { body: `[[${id}]]` } };
  const at = async (place) => linked([id, "/_id/none"], { ...files, "POST /v1/aspects/docs/locate": { body: { [ID(1).replace(/^0/, "a")]: place } } });
  const { v, api, log, link, click } = await at([{ node: "g:1" }, { node: "o:here" }]);
  assert.equal(link(id).getAttribute("href"), lasting);
  assert.equal(walk(byClass(v, "wiki-text")[0]).find((e) => e.localName === "a").getAttribute("href"), lasting, "in a Markdown file too");
  assert.equal(link("/_id/none").getAttribute("href"), "#link:%2F_id%2Fnone", "no id, no address");
  assert.ok(!api.calls.some((c) => c.path.endsWith("/locate")), "without a request");
  for (const ev of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) assert.equal((await click(id, ev)).prevented, false);
  assert.deepEqual(log, []);
  assert.equal((await click(id)).prevented, true);
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n=o:here"]]);
  const other = await at(null);
  await other.click(id);
  assert.deepEqual(other.log, [["push", lasting]]);
});

test("without the path a link that begins above the node stays a link, and a click asks for it again", { skip }, async () => {
  const trail = { body: [{ node: "g:1", name: "Folder" }, { node: "o:1", name: "Plan" }] }, kids = (n) => `GET /v1/aspects/docs/children?node=${encodeURIComponent(n)}&limit=1000`;
  let path = { status: 500, body: {} };
  const targets = ["sub/x", "x", "Plan/y", "/z/z"];
  const { v, api, log, link, click } = await linked(targets, { "GET /v1/aspects/docs/path?node=o%3A1": () => path, [kids("g:1")]: { body: [{ node: "o:7", id: "7", name: "x" }] },
    [kids("o:1")]: { body: [{ node: "o:8", id: "8", name: "y" }, { node: "o:1", id: "1", file: true, name: "a.md" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": { body: "[[y]] [[no]]/[[no/such]]" } });
  const looks = (a) => [a.getAttribute("href"), a.getAttribute("class")], asked = () => api.calls.filter((c) => c.path.endsWith("/path?node=o%3A1")).length;
  assert.deepEqual(targets.map((x) => looks(link(x))), [["#link:sub%2Fx", null], ["#link:x", null], ["#p=wiki/main&a=docs&n=o:8", null], [null, "wiki-dead"]]);
  assert.deepEqual(walk(byClass(v, "wiki-text")[0]).filter((e) => e.localName === "a").map(looks), [["#p=wiki/main&a=docs&n=o:8", null], ["#link:no", "wiki-name-ref"], [null, "wiki-dead"]]);
  assert.equal(asked(), 1);
  await click("x");
  assert.equal(asked(), 2); assert.equal(text(byClass(v, "wiki-alert")[0]), "wiki-target-unknown");
  assert.deepEqual([looks(link("x")), log], [["#link:x", null], []]);
  path = trail;
  await click("sub/x");
  assert.equal(asked(), 3); assert.equal(text(byClass(v, "wiki-alert")[0]), "wiki-target-not-found"); assert.deepEqual(looks(link("sub/x")), [null, "wiki-dead"]);
  await click("x");
  assert.equal(asked(), 3, "known by now"); assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n=o:7"]]);
  // a 401 ends the session, and an answer that comes too late leads nowhere
  path = { status: 401, body: {} };
  const out = await linked(["x"], { "GET /v1/aspects/docs/path?node=o%3A1": () => path });
  await out.click("x");
  assert.equal(byClass(out.v, "wiki-alert").length, 0);
  out.v.go(ROOT); await rest();
  assert.equal(out.api.calls.filter((c) => c.path === "/v1/aspects").length, 2);
  for (const answer of [trail, { status: 500, body: {} }]) {
    const late = held(answer); let n = 0;
    const p = await linked(["x"], { "GET /v1/aspects/docs/path?node=o%3A1": () => (n++ ? late.route() : { status: 500, body: {} }), [kids("g:1")]: { body: [{ node: "o:7", id: "7", name: "x" }] } });
    await p.click("x"); p.v.go(ROOT); await rest(); await late.give();
    assert.deepEqual(p.log, [["push", "#p=wiki/main&a=docs&n="]]); assert.equal(byClass(p.v, "wiki-alert").length, 0);
  }
});

test("a folder that fails does not make a link dead, one that may not be read does", { skip }, async () => {
  const folder = "GET /v1/aspects/docs/children?node=g%3A1&limit=1000";
  for (const status of [403, 404]) assert.equal((await linked(["a/x"], { [folder]: { status, body: {} } })).link("a/x").getAttribute("class"), "wiki-dead");
  let answer = { status: 500, body: {} };
  const { v, api, log, link, click } = await linked(["x", "Folder"], { [folder]: () => answer });
  const asked = () => api.calls.filter((c) => `GET ${c.path}` === folder).length;
  assert.deepEqual([link("x").getAttribute("href"), link("x").getAttribute("class"), asked()], ["#link:x", null, 1]);
  await click("x");
  assert.equal(asked(), 2); assert.equal(text(byClass(v, "wiki-alert")[0]), "wiki-target-unknown");
  answer = { body: [{ node: "o:7", id: "7", name: "x" }] };
  await click("x");
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n=o:7"]]);
});

const LISTED = "GET /v1/aspects/docs/children?node=o%3A1&limit=1000";
/** What takes the focus while `run` runs. */
const focused = async (run) => {
  const P = HTMLElement.prototype, focus = P.focus, seen = [];
  P.focus = function () { seen.push(this); };
  try { await run(seen); } finally { P.focus = focus; delete document.activeElement; }
};

test("the text of an object stands before its children are there; they follow below it and move nothing", { skip }, async () => {
  await focused(async (seen) => {
    const kids = held({ body: [{ node: "o:8", id: "8", name: "y", displayName: "Child y" }, { node: "o:1", id: "1", file: true, name: "a.md" }, { node: "o:1", id: "1", file: true, name: "c.pdf" }] });
    const { v, api, main, link } = await linked(["Plan/y", "Plan/no/such"], { "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: `${FRONT} [[Plan/y]] [[Plan/no/such]]` }, [LISTED]: kids.route, "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": { body: "[[y]]" } });
    const before = [...main.children];
    assert.deepEqual(before.slice(0, 3).map((e) => e.localName), ["h2", "section", "article"]);
    assert.equal(text(before.at(-1)), "wiki-files-loading"); assert.equal(byRole(main, "status"), before.at(-1).children[0]);
    assert.deepEqual([byClass(v, "wiki-files").length, byClass(v, "wiki-texts").length, seen], [0, 0, []]);
    assert.equal(link("Plan/y").getAttribute("href"), "#link:Plan%2Fy");
    await kids.give();
    assert.deepEqual(main.children, before, "all of it is the same");
    assert.deepEqual(before.at(-1).children.map((e) => e.getAttribute("class")), ["wiki-texts", "wiki-files"]);
    assert.match(text(byClass(v, "wiki-files")[0]), /^wiki-filesa\.mdc\.pdf$/);
    assert.doesNotMatch(text(main), /wiki-files-loading/);
    assert.equal(seen.length, 0);
    // the links of the body and of the file wait for the same answer
    assert.deepEqual([link("Plan/y").getAttribute("href"), link("Plan/no/such").getAttribute("class")], ["#p=wiki/main&a=docs&n=o:8", "wiki-dead"]);
    assert.equal(api.calls.filter((c) => `GET ${c.path}` === LISTED).length, 1);
  });
});

test("children that come after the reader went on are dropped", { skip }, async () => {
  const kids = [{ node: "o:8", id: "8", name: "y", pathName: "y ~2" }];
  for (const [what, end] of Object.entries({
    step: async (v) => { v.go(ROOT); },
    "another sign-in": async (v) => { v.api = fakeApi({ "GET /v1/aspects": { body: [{ name: "docs" }] } }); },
    removed: async (v) => { v.isConnected = false; },
  })) for (const answer of [{ body: [...kids, { node: "o:1", id: "1", file: true, name: "a.md" }] }, { status: 401, body: {} }]) {
    const late = held(answer), { v, api, main } = await page({ [LISTED]: late.route });
    await end(v); await rest();
    const shown = text(main), now = v.__frame.api, asked = now.calls.length;
    await late.give();
    assert.equal(text(main), shown, what); assert.equal(now.calls.length, asked, what);
    v.isConnected = true; v.go({ a: "docs", n: "o:8", v: null, q: "" }); await rest();
    if (what === "another sign-in") assert.ok(now.calls.some((c) => c.path === "/v1/aspects/docs/entry?node=o%3A8"), "no name of the old sign-in");
    assert.equal(api.calls.filter((c) => c.path === "/v1/aspects").length, 1, what);
    assert.ok(!api.calls.some((c) => c.path.includes("/file?")), what);
  }
  // a folder left while its children load
  const late = held({ body: [{ node: "o:i", id: "i", name: "_index" }] });
  const { v, api, main } = await page({ "GET /v1/aspects/docs/children?node=&limit=1000": late.route, "GET /v1/aspects/_id/entry?node=": { body: { node: "", name: "_id" } }, "GET /v1/aspects/_id/children?node=&limit=1000": { body: [] } }, "#p=wiki/main&a=docs");
  assert.equal(text(main), "wiki-loading", "a folder shows nothing before them");
  v.go({ a: "_id", n: "", v: null, q: "" }); await rest(); await late.give();
  assert.ok(!api.calls.some((c) => c.path.includes("name=_index"))); assert.equal(text(main), "_idwiki-empty");
});

test("children that fail after the text is there: a button in their place; a 401 drops what is kept", { skip }, async () => {
  for (const status of [500, 401]) {
    let answer = held({ status, body: {} });
    const { v, api, main } = await page({ [LISTED]: () => answer.route() });
    await answer.give();
    assert.match(text(main), /The plan\..*wiki-part-failed wiki-reload$/); assert.equal(byClass(v, "wiki-alert").length, 0);
    answer = held({ body: [{ node: "o:1", id: "1", file: true, name: "y" }] });
    fire(button(main, "wiki-reload"), "click"); await answer.give();
    assert.match(text(main), /The plan\..*wiki-filesy$/);
    assert.equal(api.calls.filter((c) => c.path === "/v1/aspects").length, status === 401 ? 2 : 1);
  }
  // without a view file the page waits for the children
  const alone = held({ body: [{ node: "o:8", id: "8", name: "y" }] });
  const { main } = await page({ "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { status: 404, body: {} }, [LISTED]: alone.route });
  assert.equal(text(main), "wiki-loading");
  await alone.give();
  assert.equal(text(main), "Planwiki-in-tree");
});

test("children that come while a search is typed or shown leave the field and the hits alone", { skip }, async () => {
  const kids = held({ body: [{ node: "o:1", id: "1", file: true, name: "y" }] });
  const { v, api, main, region } = await page({ [LISTED]: kids.route, [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
  await focused(async (seen) => {
    document.activeElement = field(v);
    type(v, "plan"); await kids.give();
    assert.deepEqual([seen, field(v).value, searched(api).length], [[], "plan", 0]);
    await pause(200); await rest();
    assert.equal(searched(api).length, 1); assert.match(text(region), /Hit 1/);
  });
  // the hits first, then the children
  const late = held({ body: [{ node: "o:1", id: "1", file: true, name: "y" }] });
  const p = await page({ [LISTED]: late.route, [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
  await enter(p.v, "plan"); await late.give();
  assert.deepEqual([p.main.hidden, p.region.hidden], [true, false]);
  type(p.v, "");
  assert.match(text(p.main), /The plan\..*wiki-filesy$/);
  assert.equal(p.api.calls.filter((c) => `GET ${c.path}` === LISTED).length, 1);
  assert.match(text(main), /wiki-filesy$/);
});

test("below a frozen object: the band and the state then do not wait for the children", { skip }, async () => {
  const kids = held({ body: [] });
  const { v, main } = await page({ ...pinnedRoutes(), [`GET /v1/aspects/docs/children?node=${PINNED.at}&limit=1000`]: kids.route, "GET /v1/objects/bbbb": { status: 404, body: {} } }, PINNED.hash);
  const band = byClass(v, "wiki-band")[0], said = "wiki-pinned-band — wiki-pinned-unavailable";
  assert.equal(text(band), said); assert.match(text(main), /Paper as frozen[^]*wiki-files-loading$/);
  await kids.give();
  assert.equal(byClass(v, "wiki-band")[0], band); assert.equal(text(band), said);
  assert.doesNotMatch(text(main), /wiki-files|wiki-empty/);
});
test("a path link resolved after the page was removed writes no address", { skip }, async () => {
  const folder = held({ body: [{ node: "o:7", id: "7", name: "x" }] });
  const { v, log } = await page({ "GET /v1/aspects/docs/children?node=g%3A1&limit=1000": folder.route });
  await follow(v, "x");
  v.isConnected = false; await folder.give();
  assert.deepEqual(log, []);
});
test("an id link located after the page was removed writes no address", { skip }, async () => {
  const where = held({ body: {} });
  const { v, log } = await page({ "POST /v1/aspects/docs/locate": where.route });
  await follow(v, "/_id/" + ID(1));
  v.isConnected = false; await where.give();
  assert.deepEqual(log, []);
});
test("a failing link after removal says nothing", { skip }, async () => {
  const folder = held({ status: 500, body: {} });
  const { v, log } = await page({ "GET /v1/aspects/docs/children?node=g%3A1&limit=1000": folder.route });
  await follow(v, "x");
  v.isConnected = false; await folder.give();
  assert.equal(byClass(v, "wiki-alert").length, 0);
});

test("another sign-in between two pages of children: the old listing does not go on with the new one", { skip }, async () => {
  const second = held({ body: [{ node: "o:9", id: "9", name: "z" }], headers: { "i3cm-next": "m2" } });
  const { v, api } = await page({ [LISTED]: { body: [{ node: "o:8", id: "8", name: "y" }], headers: { "i3cm-next": "m" } }, [LISTED + "&after=m"]: second.route, [LISTED + "&after=m2"]: { body: [] } });
  const fresh = fakeApi({ "GET /v1/me": { body: { id: "b", _tenant: { id: "t1" } } }, "GET /v1/aspects": { body: [{ name: "docs" }] },
    "GET /v1/aspects/docs/entry?node=o%3A1": { body: { node: "o:1", id: "1", displayName: "Plan", name: "Plan" } }, "GET /v1/aspects/docs/path?node=o%3A1": { body: [] },
    [LISTED]: { body: [] }, "GET /v1/aspects/docs/index?node=o%3A1&name=Plan": { body: "The plan." } });
  v.api = fresh; await rest();
  await second.give();
  assert.ok(!fresh.calls.some((c) => c.path.includes("after=")), "the new sign-in is not asked with a marker of the old one");
  assert.ok(api.calls.some((c) => c.path.endsWith("after=m2")));
});
test("an object located after the reader went on leads nowhere", { skip }, async () => {
  const where = held({ body: { [ID(1)]: [{ node: "g:1" }, { node: "o:here" }] } });
  const { v, log } = await page({ "POST /v1/aspects/docs/locate": where.route });
  await follow(v, "/_id/" + ID(1));
  v.go(ROOT); await rest(); await where.give();
  assert.deepEqual(log, [["push", "#p=wiki/main&a=docs&n="]]);
});

// ---- the tree of the frame ------------------------------------------------------------------------
const AT = "#p=wiki/main&a=docs", OWN = { i3cmTree: "wiki/main" };
const entries = (api) => api.calls.filter((c) => c.path.includes("/entry?")).map((c) => c.path.split("/entry?node=")[1]);
/** Routes of a node of a view, with what is below it. */
const node = (n, name, kids = [], view = "docs") => {
  const at = encodeURIComponent(n), of = encodeURIComponent(view);
  return { [`GET /v1/aspects/${of}/entry?node=${at}`]: { body: { node: n, name, displayName: name } }, [`GET /v1/aspects/${of}/path?node=${at}`]: { body: [] }, [`GET /v1/aspects/${of}/children?node=${at}&limit=1000`]: { body: kids } };
};
/** The browser's storage for one run. */
const stored = async (values, run) => {
  const before = globalThis.localStorage, kept = new Map(Object.entries(values));
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  try { await run(kept); } finally { globalThis.localStorage = before; }
};
const VIEW = "i3cm.wiki.t1.acc.aspect";

test("the tree shows every view and draws no detail; the page has no navigation of its own", { skip }, async () => {
  await focused(async (seen) => {
    const { v, api, log, tree } = await page({ "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [{ node: "o:2", id: "2", name: "Child" }] } });
    assert.deepEqual([tree.getAttribute("aspect"), tree.getAttribute("detail"), tree.met], ["*", "none", `${AT}&n=o:1`]);
    assert.deepEqual([log, tree.asked, seen], [[], [], []], "an address with a view is taken as it is, and the focus is left alone");
    assert.ok(!walk(v).some((e) => ["select", "nav"].includes(e.localName)));
    assert.doesNotMatch(text(v), /Child|wiki-in-tree/);
    assert.equal(byRole(v, "search").getAttribute("aria-label"), "wiki-search");
    // the frame sets the context of the node shown: nothing is loaded for it
    const n = api.calls.length;
    v.context = { id: "1", aspect: "docs", type: null, node: { node: "o:1" }, attrs: {} }; await rest();
    assert.equal(api.calls.length, n);
  });
});

test("a folder names the tree for its entries, one with files alone does not, an empty one says so", { skip }, async () => {
  const file = { node: "f:1:x", file: true, name: "c.pdf" }, kid = { node: "o:2", name: "Child" };
  for (const [kids, shown] of [[[kid], "Folderwiki-in-tree"], [[file, kid], "Folderwiki-filesc.pdfwiki-in-tree"], [[file], "Folderwiki-filesc.pdf"], [[], "Folderwiki-empty"]])
    assert.equal(text((await page(node("f:1:x", "Folder", kids), `${AT}&n=f:1:x`)).main), shown);
});

test("without a view in the address the tree waits until the one last used is written there", { skip }, async () => {
  const views = { body: [{ name: "_id", builtin: true }, { name: "docs" }, { name: "mail:all" }] };
  for (const [last, view] of [["mail:all", "mail:all"], ["gone", "docs"], [undefined, "docs"]]) await stored(last ? { [VIEW]: last } : {}, async (kept) => {
    const list = held(views), before = kept.get(VIEW);
    const { v, api, log, main } = await page({ "GET /v1/aspects": list.route, ...node("", "Mail", [], "mail:all") }, "#p=wiki/main");
    assert.deepEqual([treeOf(v), log], [undefined, []]);
    await list.give();
    assert.deepEqual([treeOf(v).met, log, treeOf(v).asked], [`#p=wiki/main&a=${view}&n=`, [["replace", `#p=wiki/main&a=${view}&n=`]], []]);
    assert.deepEqual([history.state, entries(api), kept.get(VIEW)], [OWN, [""], before]);
    assert.match(text(main), view === "docs" ? /^Docs/ : /^Mail/);
  });
});

test("a choice in the tree loads its node once, leaves the focus, names the node and is remembered", { skip }, async () => {
  await stored({}, (kept) => focused(async (seen) => {
    const { v, api, log, tree, main } = await page(node("g:1", "Folder"));
    const said = byClass(v, "wiki-said")[0];
    assert.deepEqual([said.getAttribute("role"), text(said), kept.size], ["status", "", 0]);
    await moved(v, `${AT}&n=g:1`);
    assert.deepEqual([text(main), text(said), entries(api), kept.get(VIEW)], ["Folderwiki-empty", "Folder", ["o%3A1", "g%3A1"], "docs"]);
    // the same node again, as when the frame reads it anew
    await moved(v, `${AT}&n=g:1`);
    assert.equal(entries(api).length, 2);
    assert.deepEqual([log, tree.asked, seen], [[], [], []], "the tree has written the address and moved itself");
  }));
});

test("another view chosen in the tree shows its root; Back shows the node before", { skip }, async () => {
  const { v, api, log, main } = await page(node("", "By id", [], "_id"));
  await moved(v, "#p=wiki/main&a=_id");
  assert.match(text(main), /^By id/);
  await moved(v, `${AT}&n=o:1`);
  assert.match(text(main), /The plan\./);
  assert.deepEqual([entries(api), log], [["o%3A1", "", "o%3A1"], []]);
});

test("a step in the page is written once, keeps the state of the frame, moves the tree and takes the focus", { skip }, async () => {
  await stored({}, (kept) => focused(async (seen) => {
    const { v, api, log, tree, main } = await page({ ...node("g:1", "Folder"), [S("plan")]: { body: { hits: [], total: 0 } } });
    history.state = { other: 1 };
    const kept1 = { other: 1, ...OWN };
    v.go({ a: "docs", n: "g:1", v: null, q: "" }); await rest();
    assert.deepEqual([log, history.state, tree.asked], [[["push", `${AT}&n=g:1`]], kept1, [["docs", "g:1"]]]);
    assert.deepEqual([entries(api), seen, text(byClass(v, "wiki-said")[0]), kept.size], [["o%3A1", "g%3A1"], [main.children[0]], "", 0]);
    // the same node at a version and a search stay with it: the tree is not asked
    v.go({ a: "docs", n: "g:1", v: 2, q: "" }); await rest();
    await enter(v, "plan");
    assert.deepEqual([log.slice(1), history.state, tree.asked.length], [[["push", `${AT}&n=g:1&v=2`], ["push", `${AT}&n=g:1&v=2&q=plan`]], kept1, 1]);
    type(v, "");
    assert.deepEqual([log.at(-1), history.state], [["replace", `${AT}&n=g:1&v=2`], kept1]);
  }));
});

test("a node the tree does not find stays on the page", { skip }, async () => {
  const { v, tree, main } = await page(node("g:1", "Folder"));
  tree.select = async () => false;
  v.go({ a: "docs", n: "g:1", v: null, q: "" }); await rest();
  assert.equal(text(main), "Folderwiki-empty");
});

test("an address the tree has moved on is not overwritten before its event comes", { skip }, async () => {
  // a version dropped below a frozen object
  const entry = held({ body: PINNED.entry });
  const pinned = await page({ ...pinnedRoutes(), [`GET /v1/aspects/docs/entry?node=${PINNED.at}`]: entry.route }, `${PINNED.hash}&v=3`);
  location.hash = `${AT}&n=o:1`; await entry.give();
  assert.deepEqual([pinned.log, location.hash], [[], `${AT}&n=o:1`]);
  await moved(pinned.v, location.hash);
  assert.match(text(pinned.main), /The plan\./);
  // a node of the address that turns out invalid
  const bogus = held({ status: 400, body: { error_id: "aspect.bad_node" } });
  const start = await page({ "GET /v1/aspects/docs/entry?node=bogus": bogus.route }, `${AT}&n=bogus`);
  location.hash = `${AT}&n=o:1`; await bogus.give();
  assert.deepEqual([start.log, start.tree.asked], [[], []]);
  // a search begun then belongs to the node chosen
  const { v, log, api, main } = await page({ [S("plan")]: { body: { hits: [], total: 0 } }, ...node("g:1", "Folder") });
  location.hash = `${AT}&n=g:1`; await enter(v, "plan");
  assert.deepEqual(log, [["push", `${AT}&n=g:1&q=plan`]]);
  await moved(v, location.hash);
  assert.equal(searched(api).length, 1, "nor asked again when the event comes");
  type(v, ""); await rest();
  assert.deepEqual([text(main), location.hash, entries(api)], ["Folderwiki-empty", `${AT}&n=g:1`, ["o%3A1", "g%3A1"]]);
});

test("an invalid address with the tree there moves the tree to the start of a view", { skip }, async () => {
  const { v, log, tree } = await page();
  await moved(v, `${AT}&n=o:1&v=x`);
  assert.deepEqual([log, tree.asked], [[["replace", `${AT}&n=`]], [["docs", ""]]]);
  assert.match(text(byClass(v, "wiki-alert")[0]), /wiki-address-invalid/);
  // also when that start is what is shown
  await moved(v, `${AT}&v=x`);
  assert.match(text(byClass(v, "wiki-alert")[0]), /wiki-address-invalid/);
});

test("a file chosen in the tree: marked or unfolded, never downloaded; one that is not there is said", { skip }, async () => {
  const files = { "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: ["a.md", "b.md", "c.pdf"].map((name) => ({ node: "o:1", id: "1", file: true, name, pathName: name })) } };
  const texts = { "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": { body: "Text a" }, "GET /v1/aspects/docs/file?node=o%3A1&name=b.md": { body: "Text b" } };
  const { v, api, tree, main } = await page({ ...files, ...texts, ...node("g:1", "Folder") }, `${AT}&n=o:1&f=c.pdf`);
  const marked = () => walk(v).filter((e) => e.getAttribute?.("aria-current")).map(text), asked = () => api.calls.filter((c) => c.path.includes("/file?")).map((c) => c.path.split("name=")[1]);
  const scrolled = () => globalThis.scrolled.splice(0).map((e) => e.localName);
  assert.match(text(main), /The plan\./);
  assert.deepEqual([marked(), scrolled(), asked()], [["c.pdf"], ["button"], ["a.md"]]);
  await moved(v, `${AT}&n=o:1&f=b.md`);
  const part = walk(v).find((e) => e.localName === "details");
  assert.deepEqual([part.open, text(part), marked(), scrolled(), asked()], [true, "b.mdText b", [], ["details"], ["a.md", "b.md"]]);
  part.dispatchEvent({ type: "toggle" }); await rest();
  assert.equal(asked().length, 2, "unfolded, it is not read twice");
  await moved(v, `${AT}&n=o:1&f=no.pdf`);
  assert.equal(text(byClass(v, "wiki-alert")[0]), "wiki-file-not-found"); assert.match(text(main), /The plan\./);
  await moved(v, `${AT}&n=o:1&f=a.md`);
  assert.deepEqual([byClass(v, "wiki-alert").length, scrolled(), asked().length, entries(api).length], [0, ["section"], 2, 1], "the node stays, only the file changes");
  // a step to the node itself leaves the file, in the tree too
  v.go({ a: "docs", n: "o:1", v: 2, q: "" }); await rest();
  assert.deepEqual([location.hash, tree.asked], [`${AT}&n=o:1&v=2`, [["docs", "o:1"]]]);
  // a list that is cut short does not say that a file is missing
  const cut = "GET /v1/aspects/docs/children?node=o%3A1&limit=1000";
  const short = await page({ [cut]: { ...files[cut], headers: { "i3cm-next": "m" } }, [`${cut}&after=m`]: { body: [], headers: { "i3cm-next": "m" } }, ...texts }, `${AT}&n=o:1&f=no.pdf`);
  assert.equal(byClass(short.v, "wiki-alert").length, 0);
});

test("a Markdown file whose text comes after another choice is not scrolled to", { skip }, async () => {
  const late = held({ body: "Text" });
  const { v } = await page({ "GET /v1/aspects/docs/children?node=o%3A1&limit=1000": { body: [{ node: "o:1", id: "1", file: true, name: "a.md" }] }, "GET /v1/aspects/docs/file?node=o%3A1&name=a.md": late.route }, `${AT}&n=o:1&f=a.md`);
  await moved(v, `${AT}&n=o:1`); globalThis.scrolled = []; await late.give();
  assert.deepEqual(globalThis.scrolled, []);
});

// ---- the page with the decisions of the frame's own tree --------------------------------------------
const treeLib = ui && fs.existsSync(path.join(ui, "lib", "aspect-tree.js")) ? pathToFileURL(path.join(ui, "lib", "aspect-tree.js")).href : null;
test("with the frame's tree: one entry per step, one load per node, no loop, Back and Forward", { skip: skip || (treeLib ? false : "this frame has no <base-aspect-tree>") }, async () => {
  const { aspectTreeNav } = await import(treeLib);
  const views = [{ name: "docs", displayName: "Docs" }, { name: "mail:all", displayName: "Mail" }, { name: "_id", builtin: true }];
  let api = null, nav = null;
  /** The building block of the frame without its drawing: started when it is put into the page. */
  class FrameTree extends HTMLElement {
    selects = 0;
    set parentNode(p) {
      nav ??= aspectTreeNav({ api: (...a) => api(...a), history, location, key: () => "wiki/main", aspects: views, detail: "none",
        tree: { show() {}, clear() {}, mark: async () => true }, apply: (r) => { if (r.setContext) viewer.context = r.context; },
        selected: (context) => { this.selects++; for (const f of this.listeners.select ?? []) f({ type: "select", detail: context }); } });
      queueMicrotask(() => nav.start()); // as the frame: after the components of the page
    }
    select(aspect, n) { return nav.select(aspect, n); }
  }
  let viewer = null;
  const plain = customElements.get("base-aspect-tree"), connect = document.connect;
  document.connect = (e) => { viewer = e; return connect(e); };
  customElements.define("base-aspect-tree", FrameTree);
  try {
    await stored({ [VIEW]: "mail:all" }, async (kept) => {
      const detail = (n) => ({ body: { node: { node: n, id: n.slice(2), type: "docs:Page" }, attributes: [] } });
      const p = await page({ "GET /v1/aspects": { body: views }, ...node("", "Mail", [], "mail:all"), ...node("g:1", "Folder"), "GET /v1/aspects/docs/node?node=g%3A1": detail("g:1"), "GET /v1/aspects/docs/node?node=o%3A1": detail("o:1") }, "#p=wiki/main");
      api = p.api;
      const tree = treeOf(p.v), trail = [[location.hash, history.state]];
      const note = () => trail.push([location.hash, history.state]);
      /** What the browser does on Back and Forward: address and state first, then the event. */
      const travel = async (i) => { [location.hash, history.state] = trail[i]; await nav.popstate(); await rest(); };
      // the view last used, not the first one of the tree; the entry is completed, none is added
      assert.deepEqual([location.hash, p.log.every(([how]) => how === "replace"), nav.aspect, nav.owns()], ["#p=wiki/main&a=mail:all&n=", true, "mail:all", true]);
      p.log.length = 0;
      await nav.switchTo("docs"); await rest(); note();
      await nav.choose("docs", { node: "g:1", displayName: "Folder" }); await rest(); note();
      p.v.go({ a: "docs", n: "o:1", v: null, q: "" }); await rest(); note();
      assert.deepEqual(p.log, [["push", AT], ["push", `${AT}&n=g:1`], ["push", `${AT}&n=o:1`]]);
      assert.deepEqual([entries(p.api), tree.selects, nav.current.node, nav.context.node.node], [["", "", "g%3A1", "o%3A1"], 2, "o:1", "o:1"]);
      assert.deepEqual([nav.owns(), kept.get(VIEW)], [true, "docs"]);
      p.log.length = 0;
      await travel(2); assert.match(text(p.main), /^Folder/);
      await travel(3); assert.match(text(p.main), /The plan\./);
      await travel(0); assert.match(text(p.main), /^Mail/);
      assert.deepEqual([p.log, tree.selects, entries(p.api).length], [[], 5, 7]);
      // the root is written so that the tree finds it again on the way back
      p.v.go(ROOT); await rest(); note();
      await travel(3); await travel(4);
      assert.deepEqual([location.hash, nav.context?.node?.node], [`${AT}&n=`, ""]);
      // while the tree still asks for the node chosen: a step at the node shown, and one to the node chosen
      for (const [to, log, chosen] of [[{ a: "docs", n: "", v: 2, q: "" }, ["push", `${AT}&n=&v=2`], ""], [{ a: "docs", n: "g:1", v: null, q: "" }, null, "g:1"]]) {
        await travel(4); p.log.length = 0;
        const choice = nav.choose("docs", { node: "g:1", displayName: "Folder" });
        p.v.go(to); await choice; await rest();
        assert.deepEqual([p.log.slice(1), nav.current.node], [log ? [log] : [], chosen]);
      }
    });
  } finally { customElements.define("base-aspect-tree", plain); document.connect = connect; }
});

test("a frame without the tree: the page says so and still leads on", { skip }, async () => {
  const get = customElements.get;
  customElements.get = function (name) { return name === "base-aspect-tree" ? undefined : get.call(this, name); };
  try {
    const { v, main } = await page(node("g:1", "Folder"));
    assert.equal(treeOf(v), undefined);
    assert.equal(text(byClass(v, "wiki-tree")[0]), "wiki-no-tree"); assert.match(text(main), /The plan\./);
    v.go({ a: "docs", n: "g:1", v: null, q: "" }); await rest();
    assert.equal(text(main), "Folderwiki-empty");
  } finally { customElements.get = get; }
});

test("a start that failed: the first step puts the tree beside the page", { skip }, async () => {
  const { v } = await page({ "GET /v1/aspects": { status: 500, body: {} } }, "#p=wiki/main");
  assert.equal(treeOf(v), undefined);
  v.go({ a: "docs", n: "o:1", v: null, q: "" }); await rest();
  assert.deepEqual([treeOf(v).met, treeOf(v).asked], [`${AT}&n=o:1`, []]);
});

test("Back and Forward: the focus goes to the heading when it stood in the page, and stays in the tree and the field", { skip }, async () => {
  for (const [where, moves] of [["main", true], ["tree", false], ["field", false], [null, false]]) await focused(async (seen) => {
    const { v, tree, main } = await page(node("g:1", "Folder"));
    document.activeElement = { main: main.children[0], tree, field: field(v) }[where];
    await moved(v, `${AT}&n=g:1`);
    assert.deepEqual([seen, text(byClass(v, "wiki-said")[0])], moves ? [[main.children[0]], ""] : [[], "Folder"], String(where));
  });
});

test("search: a button above the hits closes it, and the focus goes to the heading", { skip }, async () => {
  await focused(async (seen) => {
    const { v, log, main } = await page({ [S("plan")]: { body: { hits: [hit(1)], total: 1 } } });
    await enter(v, "plan");
    seen.length = 0; document.activeElement = button(v, "wiki-search-close");
    fire(button(v, "wiki-search-close"), "click"); await rest();
    assert.deepEqual([field(v).value, main.hidden, byClass(v, "wiki-hits")[0].hidden, log.at(-1)], ["", false, true, ["replace", `${AT}&n=o:1`]]);
    assert.deepEqual(seen, [main.children[0]]);
  });
});

test("a node that is not valid is left for the root of its own view", { skip }, async () => {
  await stored({ [VIEW]: "docs" }, async () => {
    const { log } = await page({ "GET /v1/aspects": { body: [{ name: "docs" }, { name: "mail:all" }] }, ...node("", "Mail", [], "mail:all"),
      "GET /v1/aspects/mail%3Aall/entry?node=bogus": { status: 400, body: { error_id: "aspect.bad_node" } } }, "#p=wiki/main&a=mail:all&n=bogus");
    assert.deepEqual(log, [["replace", "#p=wiki/main&a=mail:all&n="]]);
  });
});

test("another sign-in gets a tree of its own; a state that is no object is not taken apart", { skip }, async () => {
  const { v, api, tree } = await page(node("g:1", "Folder"));
  v.api = (...a) => api(...a); await rest();
  assert.ok(treeOf(v) && treeOf(v) !== tree);
  assert.equal(walk(v).filter((e) => e.localName === "base-aspect-tree").length, 1);
  history.state = "ab";
  v.go({ a: "docs", n: "g:1", v: null, q: "" }); await rest();
  assert.deepEqual(history.state, OWN);
});

test("a root the kernel refuses is asked for once and said, also after a node that is not valid", { skip }, async () => {
  const bad = { status: 400, body: { error_id: "aspect.bad_node" } };
  for (const [hash, asked] of [["#p=wiki/main", [""]], [AT, [""]], [`${AT}&n=bogus`, ["bogus", ""]]]) {
    // a loop would never end: the route gives up
    let n = 0;
    const root = () => { if (++n > 5) throw Object.assign(new Error("loop"), { status: 500 }); return bad; };
    const { v, api } = await page({ "GET /v1/aspects/docs/entry?node=": root, "GET /v1/aspects/docs/entry?node=bogus": bad }, hash);
    assert.deepEqual(entries(api), asked, hash);
    assert.match(text(byClass(v, "wiki-alert")[0]), /wiki-address-invalid/);
    assert.doesNotMatch(text(v), /wiki-loading/);
  }
});

test("a step to the node the tree has just written leaves its address to an older answer", { skip }, async () => {
  const entry = held({ body: PINNED.entry });
  const p = await page({ ...pinnedRoutes(), [`GET /v1/aspects/docs/entry?node=${PINNED.at}`]: entry.route }, `${PINNED.hash}&v=3`);
  location.hash = `${AT}&n=o:1`;
  p.v.go({ a: "docs", n: "o:1", v: null, q: "" }); await entry.give();
  assert.deepEqual([p.log, location.hash], [[], `${AT}&n=o:1`]);
});
