// The search among the children of a node: its pure functions, and the part of the page with the
// frame's minimal DOM and a fake api (no browser). Run like component.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ui = process.env.I3CM_FRAME_UI;
const skip = ui ? false : "set I3CM_FRAME_UI to the frame's ui/ directory";
const { installDom, fakeApi, settle } = ui ? await import(pathToFileURL(path.join(ui, "lib", "testing.js")).href) : {};
installDom?.();
if (ui) {
  const P = HTMLElement.prototype;
  P.focus = function () { document.activeElement = this; };
  P.blur = function () { document.activeElement = null; };
  P.removeAttribute ??= function (k) { this.attributes.delete(k); };
}
const mod = ui ? await import("../../i3cm/ui/child-search.ts") : {};
const { el } = ui ? await import("@i3cm/ui") : {};

const walk = (e, out = []) => { for (const k of e.children ?? []) if (typeof k === "object") { out.push(k); walk(k, out); } return out; };
const text = (e) => (e.children ?? []).map((k) => (typeof k === "object" ? text(k) : String(k))).join("") || (e.children?.length ? "" : e.textContent ?? "");
const rest = async () => { for (let i = 0; i < 12; i++) await settle(); };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const P = (q, after) => `GET /v1/aspects/docs/children?node=o%3A1&q=${q}&prefix=true&limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`;
const node = (n, more = {}) => ({ node: `o:${n}`, id: String(n), displayName: `Entry ${n}`, name: `Entry ${n}`, ...more });
const ok = (nodes, next) => ({ body: nodes, ...(next ? { headers: { "i3cm-next": next } } : {}) });

function make(routes, api = fakeApi(routes)) {
  const list = el("div", {}, "the list");
  let out = 0;
  const s = mod.childSearch({ api, t: (k, a) => (a ? `${k}:${a.n}` : k), aspect: "docs", node: "o:1", list,
    item: (k) => { const a = el("a", {}, k.displayName), li = el("li", {}, a); li.querySelector ??= () => a; return li; },
    shown: (k) => k.name !== "_index", signedOut: () => { out++; } });
  const all = () => walk(s.element);
  const input = all().find((e) => e.localName === "input"), form = all().find((e) => e.localName === "form");
  const fire = (e, type, ev = {}) => { const x = { type, preventDefault() {}, ...ev }; e[`on${type}`]?.(x); for (const f of e.listeners?.[type] ?? []) f(x); };
  return { api, list, s, input,
    type: (q) => { input.value = q; fire(input, "input"); },
    enter: async (q) => { input.value = q; fire(form, "submit"); await rest(); },
    key: (k) => fire(input, "keydown", { key: k }),
    press: async (name) => { const b = all().find((e) => e.localName === "button" && text(e) === name); assert.ok(b, name); document.activeElement = null; fire(b, "click"); await rest(); },
    stand: (name) => all().find((e) => e.localName === "button" && text(e) === name).focus(),
    buttons: () => all().filter((e) => e.localName === "button").map(text),
    found: () => all().filter((e) => e.localName === "li").map(text),
    count: () => text(all().find((e) => e.getAttribute?.("role") === "status")),
    alert: () => { const a = all().find((e) => e.getAttribute?.("role") === "alert"); return a && text(a); },
    busy: () => all().find((e) => e.getAttribute?.("aria-busy"))?.getAttribute("aria-busy"),
    running: () => !all().find((e) => e.localName === "span" && text(e) === "wiki-find-running").hidden,
    signedOut: () => out };
}

test("which lists have the field", { skip }, () => {
  const objects = (n) => Array.from({ length: n }, (_, i) => node(i)), groups = Array.from({ length: 30 }, (_, i) => ({ node: `g:${i}` }));
  assert.equal(mod.hasSearch(objects(19)), false);
  assert.equal(mod.hasSearch(objects(20)), true);
  assert.equal(mod.hasSearch(objects(1), true), true);
  assert.equal(mod.hasSearch(groups, true), false);
  assert.equal(mod.hasSearch([], true), true);
  assert.equal(mod.hasSearch([]), false);
  assert.equal(mod.hasSearch([...groups, node(1)]), true);
  assert.equal(mod.hasSearch(groups.map((g) => ({ ...g, id: "1", file: true }))), false, "files carry an id too");
});

test("the request and the line above the finds", { skip }, () => {
  assert.equal(mod.childSearchPath("a b", "g:x&y", " two words "), "/v1/aspects/a%20b/children?node=g%3Ax%26y&q=two+words&prefix=true&limit=100");
  assert.match(mod.childSearchPath("docs", "", "x", "o:9"), /\?node=&q=x&.*&after=o%3A9$/);
  const line = (n, s) => mod.foundLine(n, s).key;
  assert.deepEqual([line(2, "end"), line(0, "end"), line(2, "more"), line(0, "more"), line(2, "stuck"), line(0, "stuck")],
    ["wiki-find-count", "wiki-find-none", "wiki-find-count-more", "wiki-find-none-yet", "wiki-find-count-stuck", "wiki-find-stuck"]);
});

test("typing asks once after the wait, from two characters; Escape and an empty field bring the list back unasked", { skip }, async () => {
  const x = make({ [P("pl")]: ok([node(7), node(8, { file: true }), node(9, { name: "_index" })]) });
  x.type("p"); await pause(200); await rest();
  assert.equal(x.api.calls.length, 0);
  x.type("pl"); x.type("pl"); await pause(50);
  assert.equal(x.api.calls.length, 0, "not before the wait");
  await pause(150); await rest();
  assert.equal(x.api.calls.length, 1);
  assert.deepEqual([x.found(), x.count(), x.list.hidden, x.busy()], [["Entry 7"], "wiki-find-count:1", true, "false"]);
  x.type("p"); await pause(200); await rest();
  assert.deepEqual([x.found(), x.api.calls.length], [["Entry 7"], 1], "one character leaves what is shown");
  x.key("Escape");
  assert.deepEqual([x.found(), x.count(), x.list.hidden, x.input.value, x.api.calls.length], [[], "", false, "", 1]);
  await x.enter("pl"); x.type("");
  assert.deepEqual([x.list.hidden, x.api.calls.length], [false, 2]);
});

test("an empty page with a marker is not the end; after five requests the reader decides", { skip }, async () => {
  const x = make({ [P("a")]: ok([], "o:1"), [P("a", "o:1")]: ok([], "o:2"), [P("a", "o:2")]: ok([node(30)], "o:30"), [P("a", "o:30")]: ok([node(30), node(31)]) });
  await x.enter("a");
  assert.equal(x.api.calls.length, 3, "until something is found");
  assert.deepEqual([x.found(), x.count(), x.buttons()], [["Entry 30"], "wiki-find-count-more:1", ["wiki-find-more"]]);
  await x.press("wiki-find-more");
  assert.deepEqual([x.found(), x.count(), x.buttons()], [["Entry 30", "Entry 31"], "wiki-find-count:2", []], "no doubles");
  assert.equal(text(document.activeElement), "Entry 31");

  const y = make(Object.fromEntries([undefined, "m1", "m2", "m3", "m4", "m5"].map((m, i) => [P("a", m), i < 5 ? ok([], `m${i + 1}`) : ok([])])));
  await y.enter("a");
  assert.deepEqual([y.api.calls.length, y.count(), y.buttons()], [5, "wiki-find-none-yet", ["wiki-find-more"]]);
  await y.press("wiki-find-more");
  assert.deepEqual([y.api.calls.length, y.count(), y.buttons()], [6, "wiki-find-none", []]);
  assert.equal(text(document.activeElement), "wiki-find-none");
});

test("a marker that comes back ends the search and says so", { skip }, async () => {
  const x = make({ [P("a")]: ok([node(1)], "o:1"), [P("a", "o:1")]: ok([node(1)], "o:1") });
  await x.enter("a"); await x.press("wiki-find-more");
  assert.deepEqual([x.found(), x.count(), x.buttons()], [["Entry 1"], "wiki-find-count-stuck:1", []]);
});

test("a late answer shows nothing: after a new text, after the end, after stop", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const x = make({ [P("old")]: async () => { await wait; return ok([node(1)]); }, [P("new")]: ok([node(2)]) });
  await x.enter("old");
  assert.deepEqual([x.busy(), x.running()], ["true", true]);
  await x.enter("new"); give(); await rest();
  assert.equal(x.running(), false);
  assert.deepEqual(x.found(), ["Entry 2"]);
  for (const stop of [(y) => y.key("Escape"), (y) => y.s.stop()]) {
    let go; const later = new Promise((r) => { go = r; });
    const y = make({ [P("old")]: async () => { await later; return ok([node(1)]); } });
    await y.enter("old"); stop(y); go(); await rest();
    assert.deepEqual([y.found(), y.list.hidden, y.busy()], [[], false, "false"]);
  }
});

test("a new text gives up the old request, and no wait outlives its search", { skip }, async () => {
  const signals = [], api = async (path, init) => { signals.push([path, init.signal]); return new Promise(() => {}); };
  const x = make({}, api);
  await x.enter("old"); await x.enter("new");
  assert.deepEqual(signals.map(([, s]) => s.aborted), [true, false]);
  x.s.stop();
  assert.equal(signals[1][1].aborted, true);
  for (const end of [(y) => y.enter("pl"), (y) => y.s.stop(), (y) => y.key("Escape")]) {
    const y = make({ [P("pl")]: ok([node(1)]) });
    y.type("pl"); await end(y);
    const n = y.api.calls.length;
    await pause(200); await rest();
    assert.equal(y.api.calls.length, n);
  }
  const z = make({ [P("pl")]: ok([node(1)]) });
  await z.enter("pl"); z.s.stop();
  assert.deepEqual([z.input.value, z.list.hidden, z.found(), z.count()], ["", false, [], ""]);
});

test("a button never mixes two searches: it goes with the next one, and a waiting text comes first", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const x = make({ [P("aa")]: ok([node(1)], "o:1"), [P("bb")]: async () => { await wait; return ok([node(2)]); } });
  await x.enter("aa");
  assert.deepEqual(x.buttons(), ["wiki-find-more"]);
  await x.enter("bb");
  assert.deepEqual([x.found(), x.buttons()], [["Entry 1"], []]);
  give(); await rest();
  assert.deepEqual(x.found(), ["Entry 2"]);

  const y = make({ [P("aa")]: ok([node(1)], "o:1"), [P("aab")]: ok([node(3)]) });
  await y.enter("aa"); y.type("aab"); await y.press("wiki-find-more");
  assert.deepEqual([y.api.calls.length, y.found(), text(document.activeElement)], [2, ["Entry 3"], "Entry 3"]);
});

test("each search starts afresh: finds shared with the last one, the wait from the last key, a text that failed", { skip }, async () => {
  const x = make({ [P("aa")]: ok([node(1), node(2)]), [P("aab")]: ok([node(2)]) });
  await x.enter("aa"); await x.enter("aab");
  assert.deepEqual([x.found(), x.count()], [["Entry 2"], "wiki-find-count:1"]);
  x.type("aa"); x.type("aab"); await pause(200); await rest();
  assert.equal(x.api.calls.length, 2, "the text just asked is not asked again");

  const y = make({ [P("pla")]: ok([node(1)]) });
  y.type("pl"); await pause(100); y.type("pla"); await pause(60);
  assert.equal(y.api.calls.length, 0, "each key starts the wait again");
  await pause(150); await rest();
  assert.deepEqual(y.api.calls.map((c) => `GET ${c.path}`), [P("pla")]);

  let fail = true;
  const z = make({ [P("aa")]: ok([node(5)]), [P("bb")]: () => (fail ? { status: 503, body: { error_id: "search.unavailable" } } : ok([node(1)])) });
  await z.enter("aa"); await z.enter("bb"); fail = false;
  assert.deepEqual([z.found(), z.count()], [[], ""], "nothing is left of the search before");
  z.type("b"); z.type("bb"); await pause(200); await rest();
  assert.deepEqual([z.found(), z.alert()], [["Entry 1"], undefined]);
});

test("the count is a live region that is there from the start, outside of what is hidden", { skip }, () => {
  const x = make({}), held = walk(x.s.element).filter((e) => e.hidden || e.hasAttribute?.("hidden")).flatMap((e) => walk(e));
  assert.ok(held.length);
  assert.ok(!held.some((e) => e.getAttribute?.("role") === "status"));
});

test("whoever stands on the button when a search starts goes along with it", { skip }, async () => {
  const x = make({ [P("aa")]: ok([node(1)], "o:1"), [P("aab")]: ok([node(3)]) });
  await x.enter("aa"); x.type("aab"); x.stand("wiki-find-more"); await pause(200); await rest();
  assert.deepEqual([x.found(), text(document.activeElement)], [["Entry 3"], "Entry 3"]);
});

test("errors stand in place of the finds; finds stay when a further page fails, and it goes on from there", { skip }, async () => {
  let fail = true;
  const x = make({ [P("a")]: ok([node(1)], "o:1"), [P("a", "o:1")]: () => (fail ? { status: 503, body: { error_id: "search.unavailable" } } : ok([node(2)])) });
  await x.enter("a"); await x.press("wiki-find-more");
  assert.deepEqual([x.found(), x.alert(), x.buttons()], [["Entry 1"], "wiki-search-unavailable", ["wiki-search-again"]]);
  assert.equal(text(document.activeElement), "wiki-search-again");
  fail = false; await x.press("wiki-search-again");
  assert.deepEqual([x.found(), x.alert(), x.count()], [["Entry 1", "Entry 2"], undefined, "wiki-find-count:2"]);
  assert.deepEqual(x.api.calls.slice(1).map((c) => /after=o%3A1$/.test(c.path)), [true, true], "from the marker that failed");

  const status = async (s, body) => { const y = make({ [P("a")]: { status: s, body } }); await y.enter("a"); return [y.alert(), y.buttons(), y.signedOut()]; };
  assert.deepEqual(await status(400, { error_id: "search.too_many_terms", description: "Too many." }), ["Too many.", [], 0]);
  assert.deepEqual(await status(404, { error_id: "aspect.no_group" }), ["wiki-not-found", [], 0]);
  assert.deepEqual(await status(404, { error_id: "request.unknown_path" }), ["wiki-search-missing", [], 0]);
  assert.deepEqual(await status(401, {}), [undefined, [], 1]);
});

test("a marker the kernel no longer knows: the search starts again from the first page", { skip }, async () => {
  let lost = true;
  const x = make({ [P("a")]: () => (lost ? ok([node(1)], "m") : ok([node(3)])), [P("a", "m")]: { status: 400, body: { error_id: "after.unknown", description: "Unknown marker." } } });
  await x.enter("a"); await x.press("wiki-find-more");
  assert.deepEqual([x.found(), x.alert(), x.buttons()], [["Entry 1"], "Unknown marker.", ["wiki-search-again"]]);
  lost = false; await x.press("wiki-search-again");
  assert.deepEqual([x.found(), x.alert(), x.count(), x.buttons()], [["Entry 3"], undefined, "wiki-find-count:1", []], "what is gone since is gone from the finds");
  assert.deepEqual(x.api.calls.map((c) => /after=/.test(c.path)), [false, true, false]);
});

test("the focus stays with whoever went elsewhere while the kernel searched", { skip }, async () => {
  let give; const wait = new Promise((r) => { give = r; });
  const x = make({ [P("a")]: ok([node(1)], "o:1"), [P("a", "o:1")]: async () => { await wait; return ok([node(2)]); } });
  await x.enter("a"); await x.press("wiki-find-more");
  x.input.focus(); give(); await rest();
  assert.equal(x.found().length, 2);
  assert.equal(document.activeElement, x.input);

  let go; const later = new Promise((r) => { go = r; });
  const y = make({ [P("a")]: ok([node(1)], "o:1"), [P("a", "o:1")]: async () => { await later; return ok([node(2)]); } });
  await y.enter("a"); await y.press("wiki-find-more");
  document.activeElement = document.body ?? null; go(); await rest();
  assert.equal(y.found().length, 2);
  assert.equal(document.activeElement, document.body ?? null, "a click beside every control counts too");
});
