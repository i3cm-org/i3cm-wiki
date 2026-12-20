// Component test of <wiki-viewer> with the frame's minimal DOM and fake api (no browser):
//   I3CM_FRAME_UI=<frame>/ui node --experimental-strip-types --import ./test/ui/frame-hook.mjs --test test/ui/*.test.mjs
// Skipped without I3CM_FRAME_UI. Rendering of Markdown, focus and keyboard are checked in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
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
  globalThis.location = { hash: "" };
  globalThis.history = { pushState: (_s, _t, h) => { location.hash = h; }, replaceState: (_s, _t, h) => { location.hash = h; } };
  globalThis.window = { addEventListener() {} };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
}

// the minimal DOM keeps textContent from the moment of append: read the tree itself
const text = (e) => (e.localName === "style" ? "" : (e.children ?? []).map((k) => (typeof k === "object" ? text(k) : String(k))).join("") || (e.children?.length ? "" : e.textContent ?? ""));
const walk = (e, out = []) => { for (const k of e.children ?? []) if (typeof k === "object") { out.push(k); walk(k, out); } return out; };

async function open(hash, routes) {
  const { translator } = await import("@i3cm/ui");
  const { WikiViewer } = await import("../../i3cm/ui/wiki.ts");
  if (!customElements.get("wiki-viewer")) customElements.define("wiki-viewer", WikiViewer);
  location.hash = hash;
  const api = fakeApi({
    "GET /v1/me": { body: { id: "acc", _tenant: { id: "t1" } } },
    "GET /v1/aspects": { body: [{ name: "docs", displayName: "Docs" }, { name: "_id", builtin: true }] },
    ...routes,
  });
  const v = document.connect(document.createElement("wiki-viewer"));
  Object.assign(v, { api, context: null, lang: "en", theme: "light", t: translator({}, "en") });
  for (let i = 0; i < 10; i++) await settle();
  return { v, api };
}

test("the module loads against the frame and defines <wiki-viewer>", { skip }, async () => {
  const mod = await import("../../i3cm/ui/wiki.ts");
  assert.equal(typeof mod.WikiViewer, "function");
});

test("the root of a view is read as an entry; its child _index is the start page", { skip }, async () => {
  const { v, api } = await open("#p=wiki&a=docs", {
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
  const links = walk(v).filter((e) => e.localName === "a").map((a) => text(a));
  assert.ok(links.includes("Plan"));
  assert.ok(!links.includes("Start"), "_index is not listed at the root");
});

test("an object shows its object view with attributes in the order of its type", { skip }, async () => {
  const md = '---\n_id: "2"\n_type: ["docs:Page"]\n_version: 4\nzeta: 1\ntitle: "Plan"\n---\nBody text';
  const { v } = await open("#p=wiki&a=docs&n=o%3A2", {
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
  const { v, api } = await open("#p=wiki&a=docs&n=o%3A3", {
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

test("failed breadcrumbs and children leave the rest of the page, with a way to load again", { skip }, async () => {
  const { v } = await open("#p=wiki&a=docs&n=o%3A4", {
    "GET /v1/aspects/docs/entry?node=o%3A4": { body: { node: "o:4", file: false, displayName: "Note", name: "Note", id: "4" } },
    "GET /v1/aspects/docs/path?node=o%3A4": { status: 500, body: { error_id: "x" } },
    "GET /v1/aspects/docs/children?node=o%3A4&limit=1000": { status: 500, body: { error_id: "x" } },
    "GET /v1/aspects/docs/index?node=o%3A4&name=Note": { body: "Still here" },
  });
  assert.match(text(v), /Still here/);
  assert.equal((text(v).match(/wiki-part-failed|not loaded/g) ?? []).length, 2);
});

test("an invalid node in the address opens the view's start with a notice", { skip }, async () => {
  const { v } = await open("#p=wiki&a=docs&n=bogus", {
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
  const { v, api } = await open("#p=wiki&a=docs&n=o%3A5", {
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
    const { v } = await open("#p=wiki&a=docs&n=o%3A6", {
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
  const { v, api } = await open("#p=wiki&a=docs&n=o%3A7", routes);
  assert.equal(api.calls.filter((c) => c.path.startsWith("/v1/types/")).length, 1);
  const second = fakeApi({ "GET /v1/me": { body: { id: "other", _tenant: { id: "t1" } } }, "GET /v1/aspects": { body: [{ name: "docs" }] }, ...routes });
  v.api = second;
  v.dispatchEvent({ type: "context-change" });
  for (let i = 0; i < 10; i++) await settle();
  assert.equal(second.calls.filter((c) => c.path.startsWith("/v1/types/")).length, 1, "the new sign-in asks itself");
});

test("Markdown files: a folded one loads when opened, a failed one offers to load again, a large one is not shown", { skip }, async () => {
  let fail = true;
  const { v, api } = await open("#p=wiki&a=docs&n=o%3A8", {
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
