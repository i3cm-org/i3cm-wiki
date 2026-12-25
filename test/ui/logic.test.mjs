// Logic of the wiki page without a browser:
//   node --experimental-strip-types --test test/ui/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAddress, formatAddress, objectAddress } from "../../i3cm/ui/address.ts";
import { parseView, parseFrontMatter, get } from "../../i3cm/ui/frontmatter.ts";
import { kindsOf, classify, walk, named } from "../../i3cm/ui/links.ts";
import { describe } from "../../i3cm/ui/errors.ts";
import { buildModel, defaultViews, iconPath, typeInfo, showValue } from "../../i3cm/ui/object-view-model.ts";
import { searchPath, searches, nextMarker, snippetParts, hitsOf, countLine, notesOf, hitTarget } from "../../i3cm/ui/search.ts";
import { keys, readOpen, writeOpen, readAspect, writeAspect } from "../../i3cm/ui/settings.ts";

test("names in paths: pathName of the kernel wins, else name or fallback name", () => {
  assert.equal(named({ node: "o:1", name: "Plan", pathName: "Plan ~2" }, "Plan ~2"), true);
  assert.equal(named({ node: "o:1", name: "Plan", pathName: "Plan ~2" }, "Plan"), false);
  assert.equal(named({ node: "o:1", name: "Plan", fallbackName: "Plan (2026)" }, "Plan (2026)"), true);
});

test("a link to name.md finds the node, else the Markdown file of that full name", async () => {
  const c = classify("Anleitung.md");
  assert.equal(c.kind, "path");
  assert.deepEqual(c.segments, ["Anleitung"]);
  assert.equal(c.md, "Anleitung.md");
  const kids = { "o:1": [{ node: "o:1", file: true, name: "Anleitung.md" }] };
  const hit = await walk("o:1", c.segments, async (n) => kids[n] ?? [], undefined, c.md);
  assert.equal(hit?.name, "Anleitung.md");
  const node = { "o:1": [{ node: "o:2", name: "Anleitung" }, { node: "o:1", file: true, name: "Anleitung.md" }] };
  assert.equal((await walk("o:1", c.segments, async (n) => node[n] ?? [], undefined, c.md))?.node, "o:2", "a node of that name wins");
});

test("address: views without a, node and version with a", () => {
  assert.deepEqual(parseAddress("#p=wiki/main"), { ok: true, address: null });
  assert.deepEqual(parseAddress("#p=wiki/main&a=mail%3Ainbox&n=o%3Aabc&v=3"), { ok: true, address: { a: "mail:inbox", n: "o:abc", v: 3, q: "" } });
  assert.deepEqual(parseAddress("#p=wiki&a=docs"), { ok: true, address: { a: "docs", n: "", v: null, q: "" } });
});

test("address: a version that is not a positive number, or a node without a view, is invalid", () => {
  for (const h of ["#a=x&v=0", "#a=x&v=abc", "#a=x&v=-1", "#a=x&v=1.5", "#n=o:1", "#v=2"]) assert.equal(parseAddress(h).ok, false, h);
});

test("address: formatted round trip and the lasting address of an object", () => {
  const h = formatAddress("wiki/main", { a: "dms:files", n: "g:a/b c", v: 7 });
  assert.deepEqual(parseAddress(h), { ok: true, address: { a: "dms:files", n: "g:a/b c", v: 7, q: "" } });
  assert.equal(objectAddress("wiki/main", "6F1C0000-0000-4000-8000-000000000001"), "#p=wiki/main&a=_id&n=o:6f1c0000-0000-4000-8000-000000000001");
  // written as the frame writes it, read in both forms
  assert.equal(formatAddress("wiki", { a: "a b&c", n: "f:x/y", v: null, q: "" }), "#p=wiki&a=a%20b%26c&n=f:x/y");
  for (const h of ["#p=wiki/main&a=mail:inbox&n=o:1", "#p=wiki%2Fmain&a=mail%3Ainbox&n=o%3A1"])
    assert.deepEqual(parseAddress(h), { ok: true, address: { a: "mail:inbox", n: "o:1", v: null, q: "" } }, h);
  assert.equal(formatAddress("wiki", null), "#p=wiki");
});

test("address: a file counts only beside a node, as in the frame's tree", () => {
  const file = { a: "docs", n: "o:1", f: "a b&c.pdf", v: null, q: "" };
  assert.equal(formatAddress("wiki/main", file), "#p=wiki/main&a=docs&n=o:1&f=a%20b%26c.pdf");
  assert.deepEqual(parseAddress(formatAddress("wiki/main", file)).address, file);
  // at the root the node is written, empty: without it the tree would not read the file
  assert.equal(formatAddress("wiki/main", { a: "docs", n: "", f: "x" }), "#p=wiki/main&a=docs&n=&f=x");
  for (const h of ["#a=docs&f=x", "#a=docs&n=o:1&f="]) assert.equal("f" in parseAddress(h).address, false, h);
});

// a node is opaque: whatever the kernel names it comes back as it was
const NODES = ["x".repeat(2000), "g:a/b/c", "o:1", "50%", "a%2Fb", "%zz", "a+b", "two words", "a&b=c", "a=b", "a#b", "a?b", "Übergröße ß", "📎 file"];

test("address: a node is read as it was written, whatever it holds", () => {
  for (const n of NODES) assert.equal(parseAddress(formatAddress("wiki/main", { a: "docs", n })).address.n, n, n);
  assert.equal(parseAddress(formatAddress("wiki/main", { a: "docs", n: NODES.join("") })).address.n, NODES.join(""));
  // written by others: as the frame reads it, by the rules of URLSearchParams
  for (const [raw, n] of [["a+b", "a b"], ["a%2Bb", "a+b"], ["%zz", "%zz"], ["50%", "50%"], ["a%252Fb", "a%2Fb"], ["%C3%BC", "ü"]])
    assert.equal(parseAddress(`#p=wiki/main&a=docs&n=${raw}`).address.n, n, raw);
});

test("view file: front matter line by line as JSON, broken lines kept", () => {
  const v = parseView('---\n_id: "6f1c"\n_type: ["mail:Message"]\n_version: 42\nsubject: "Offer"\nbroken line\nx: {nope\n---\n# Offer\n');
  assert.equal(v.body, "# Offer\n");
  assert.deepEqual(v.front.entries.map(([k]) => k), ["_id", "_type", "_version", "subject"]);
  assert.deepEqual(get(v.front, "_type"), ["mail:Message"]);
  assert.deepEqual(v.front.bad, ["broken line", "x: {nope"]);
  assert.equal(parseView("# no front matter").front, null);
  assert.deepEqual(parseFrontMatter("a: 1\n\nb: true").entries, [["a", 1], ["b", true]]);
});

test("links: paths from the parent folder, root, ids, dead ones", () => {
  assert.deepEqual(classify("Offer/attachments/offer.pdf"), { kind: "path", from: "parent", segments: ["Offer", "attachments", "offer.pdf"], anchor: "", bare: false });
  assert.deepEqual(classify("sub/Page.md#part-2"), { kind: "path", from: "parent", segments: ["sub", "Page"], anchor: "part-2", bare: false, md: "Page.md" });
  assert.deepEqual(classify("/top/./x/../y"), { kind: "path", from: "root", segments: ["top", "y"], anchor: "", bare: false });
  assert.deepEqual(classify("Name"), { kind: "path", from: "parent", segments: ["Name"], anchor: "", bare: true });
  assert.deepEqual(classify("/_id/6F1C0000-0000-4000-8000-000000000001"), { kind: "id", id: "6f1c0000-0000-4000-8000-000000000001", anchor: "" });
  assert.equal(classify("/_id/nope").kind, "dead");
  assert.equal(classify("../up").kind, "dead");
  assert.equal(classify("").kind, "dead");
  assert.equal(classify(".md").segments?.[0], ".md");
});

test("links: names compared after NFC, the fallback name counts", () => {
  assert.ok(named({ node: "x", name: "Müller" }, "Müller".normalize("NFC")));
  assert.ok(named({ node: "x", name: "Plan", fallbackName: "Plan ~2" }, "Plan ~2"));
  assert.ok(!named({ node: "x", name: "plan" }, "Plan"));
});

test("links: a walk starts at the node itself when the path begins with its name, ends on a node or null", async () => {
  const tree = { "": [{ node: "g:1", name: "Offer" }], "o:1": [{ node: "f:1", name: "attachments" }], "f:1": [{ node: "o:2", name: "offer.pdf", file: true }] };
  const asked = [];
  const children = async (n) => { asked.push(n); return tree[n] ?? []; };
  const hit = await walk("", ["Offer", "attachments", "offer.pdf"], children, { node: "o:1", name: "Offer" });
  assert.equal(hit.node, "o:2");
  assert.deepEqual(asked, ["o:1", "f:1"], "the parent is not asked");
  assert.equal(await walk("", ["Offer", "attachments", "offer.pdf", "deeper"], children, { node: "o:1", name: "Offer" }), null, "through a file");
  assert.equal(await walk("", ["Missing"], children), null);
});

test("errors: never forbidden, never silent", () => {
  assert.deepEqual(describe({ status: 403 }), { key: "wiki-not-found", where: "inline", retry: false });
  assert.deepEqual(describe({ status: 404 }), { key: "wiki-not-found", where: "inline", retry: false });
  assert.deepEqual(describe({ status: 404 }, "version"), { key: "wiki-version-not-visible", where: "band", retry: false });
  assert.equal(describe({ status: 401 }).key, "wiki-error-signed-out");
  assert.equal(describe({ status: 401 }).where, "none", "the frame's api handles 401");
  assert.equal(describe({ status: 400, error_id: "aspect.bad_node" }).where, "address");
  assert.equal(describe({ status: 400, error_id: "other" }).key, "wiki-error-server");
  assert.deepEqual(describe({ status: 429 }), { key: "wiki-error-busy", where: "bar", retry: true });
  assert.deepEqual(describe({ status: 500, hint: "db down" }), { key: "wiki-error-server", where: "bar", retry: true, hint: "db down" });
  assert.deepEqual(describe(new TypeError("Failed to fetch")), { key: "wiki-error-offline", where: "bar", retry: true });
});

test("object view: type order first, then alphabetical; system keys apart; room fallback", () => {
  const front = parseFrontMatter('_id: "6f1c0000-0000"\n_type: ["mail:Message"]\n_room: "0b9e1111-2222"\n_version: 42\nzeta: 1\nsubject: "Offer"\nalpha: true\nsent: "2026-12-01T10:00:00Z"');
  const ti = typeInfo({ type: { name: "mail:Message", attributes: [{ name: "subject", label: "Subject", vt: { kind: "string" } }, { name: "sent", vt: { kind: "date" } }] }, references: [] });
  const m = buildModel(front, { displayName: "" }, [ti], "");
  assert.equal(m.title, "6f1c0000");
  assert.equal(m.roomLabel, "0b9e1111");
  assert.equal(m.version, 42);
  assert.deepEqual(m.types, ["mail:Message"]);
  assert.deepEqual(m.attributes.map((r) => r.key), ["subject", "sent", "alpha", "zeta"]);
  assert.equal(m.attributes[0].label, "subject", "the kernel describes no labels");
  assert.equal(m.attributes[1].kind, "date");
  assert.deepEqual(m.system.map((r) => r.key), ["_id", "_type", "_room", "_version"]);
  assert.equal(buildModel(front, { displayName: "Offer" }, [], "Sales").roomLabel, "Sales");
  assert.equal(showValue({ key: "x", label: "x", value: true, kind: "bool" }, "en", ["ja", "nein"]), "ja");
  assert.equal(showValue({ key: "x", label: "x", value: 1234.5, kind: "number" }, "de-DE"), "1.234,5");
  assert.deepEqual([...typeInfo({ attributes: { a: "text" } })], [["a", { kind: "text" }]]);
  assert.equal(typeInfo(null).size, 0);
});

test("settings: two keys per tenant and account, guarded, unknown views dropped", () => {
  const mem = new Map();
  const s = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const k = keys("t1", "acc/1");
  assert.deepEqual(k, { open: "i3cm.wiki.t1.acc_1.open", aspect: "i3cm.wiki.t1.acc_1.aspect" });
  assert.equal(readOpen(k.open, s), false);
  writeOpen(k.open, true, s);
  assert.equal(readOpen(k.open, s), true);
  writeAspect(k.aspect, "dms:files", s);
  assert.equal(readAspect(k.aspect, ["dms:files"], s), "dms:files");
  assert.equal(readAspect(k.aspect, ["other"], s), null);
  const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(readOpen(k.open, broken), false);
  writeOpen(k.open, true, broken);
  assert.equal(readAspect(k.aspect, ["x"], broken), null);
});

test("version: the object at a version becomes the front matter as the kernel would write it", async () => {
  const { frontOf, needsOlder } = await import("../../i3cm/ui/frontmatter.ts");
  const cur = parseFrontMatter('_id: "x"\n_type: ["t:A"]\n_room: "r-now"\n_version: 9\nsubject: "new"');
  const obj = { id: "x", room: "r-then", _version: 4, content: { filename: "old.pdf" },
    types: [{ type: "t:Old", implied: false }, { type: "base:Thing", implied: true }],
    parts: [{ type: "t:Old", attributes: { subject: "old", n: 1, gone: null } }, { type: "base:Thing", attributes: { n: 2 } }] };
  const f = frontOf(obj, cur, 4);
  assert.deepEqual(f.entries, [["_id", "x"], ["_type", ["t:Old", "base:Thing"]], ["_room", "r-then"], ["_content.filename", "old.pdf"], ["_version", 4], ["subject", "old"], ["n", 2]]);
  // which answer counts: the served text, if it already is the version asked for
  assert.equal(needsOlder(parseFrontMatter("_version: 4"), 4), false);
  assert.equal(needsOlder(parseFrontMatter("_version: 9"), 4), true);
  assert.equal(needsOlder(parseFrontMatter("_version: 9"), null), false);
  assert.equal(needsOlder(null, 4), false);
});

test("address: a search with and without a view, all types only beside it", () => {
  assert.deepEqual(parseAddress("#p=wiki/main&q=plan"), { ok: true, address: { a: "", n: "", v: null, q: "plan" } });
  assert.deepEqual(parseAddress("#p=wiki/main&a=docs&n=o:1&q=a%20b&all=1"), { ok: true, address: { a: "docs", n: "o:1", v: null, q: "a b", all: true } });
  for (const h of ["#p=wiki&q=%20", "#p=wiki&all=1", "#p=wiki&q="]) assert.deepEqual(parseAddress(h), { ok: true, address: null }, h);
  assert.equal("all" in parseAddress("#a=docs&all=1").address, false);
  assert.equal("all" in parseAddress("#q=x&all=true").address, false);
  assert.equal(parseAddress("#q=x&n=o:1").ok, false);
  for (const ad of [{ a: "", n: "", v: null, q: "a/b & c", all: true }, { a: "docs", n: "o:1", v: 3, q: "x" }])
    assert.deepEqual(parseAddress(formatAddress("wiki/main", ad)), { ok: true, address: ad });
  assert.equal(formatAddress("wiki", { a: "docs", q: "", all: true }), "#p=wiki&a=docs&n=");
});

test("search: the request carries the words as typed and nothing it does not need", () => {
  const p = new URL(searchPath('  "exact phrase" -not or x ', false), "http://x").searchParams;
  assert.deepEqual([...p], [["q", '"exact phrase" -not or x'], ["prefix", "true"], ["limit", "20"], ["views", "declared"]]);
  const more = new URL(searchPath("ä", true, "m/1"), "http://x").searchParams;
  assert.equal(more.get("q"), "ä"); assert.equal(more.get("all"), "true"); assert.equal(more.get("after"), "m/1");
  assert.deepEqual([searches("ab ", true), searches("abc", true), searches("a", false), searches("  ", false)], [false, true, true, false]);
});

test("search: marker, snippet, hits", () => {
  assert.equal(nextMarker(new Headers({ "I3cm-Next": "m1" })), "m1");
  assert.equal(nextMarker(new Map([["i3cm-next", "m2"]])), "m2");
  assert.equal(nextMarker(new Map()), null);
  assert.deepEqual(snippetParts("The **zucchini** grows"), [{ text: "The ", mark: false }, { text: "zucchini", mark: true }, { text: " grows", mark: false }]);
  assert.deepEqual(snippetParts("a **b"), [{ text: "a ", mark: false }, { text: "b", mark: true }]);
  assert.deepEqual(snippetParts(undefined), []);
  const icon = "/v1/ui/modules/docs/icons/page.svg";
  const [a, b, c] = hitsOf({ hits: [
    { id: "11111111-2222", types: ["docs:Page"], displayName: "Hit", snippet: "x", truncated: true, defaultViews: [{ type: "docs:Doc", displayName: "Garden", icon }] },
    { id: "22222222-3333", types: ["docs:Note"], displayName: "Own name" }, { id: "33333333-4444" }, null] });
  assert.deepEqual([a.name, a.type, a.icon, a.truncated], ["Garden", "docs:Doc", icon, true]);
  assert.deepEqual([b.name, b.type, b.icon, b.truncated], ["Own name", "docs:Note", null, false]);
  assert.deepEqual([c.name, c.type], ["33333333", ""]);
  assert.deepEqual(hitsOf(null), []);
});

test("search: the count, what the answer warns about, where a hit leads", () => {
  assert.equal(countLine({ total: 0 }, "x", 0).key, "wiki-search-none");
  assert.equal(countLine({ total: 1 }, "x", 1).key, "wiki-search-one");
  assert.deepEqual(countLine({ total: 7 }, "x", 5), { key: "wiki-search-count", args: { n: 7 } });
  assert.deepEqual(countLine({ totalAtLeast: 10000 }, "x", 20), { key: "wiki-search-at-least", args: { n: 10000 } });
  const notes = notesOf({ complete: false, progress: 40, rebuilding: true, warnings: ["config.unknown", { id: "config.fallback", description: "d" }, { id: "config.fallback" },
    { id: "new.one", description: "Something.", hint: "Do this." }, "new.two", { id: "toString" }] });
  assert.deepEqual(notes.map((n) => n.key ?? n.text), ["wiki-search-note-building", "wiki-search-note-rebuilding", "wiki-search-note-unknown",
    "wiki-search-note-fallback", "Something. Do this.", "wiki-search-note-other", "wiki-search-note-other"]);
  assert.equal(notes[0].args.p, 40);
  assert.deepEqual(notesOf({ complete: true }), []);
  const lasting = { a: "_id", n: "o:ab", v: null, q: "" };
  assert.deepEqual(hitTarget("AB", "docs", { AB: [{ node: "g:1" }, { node: "o:ab" }] }), { a: "docs", n: "o:ab", v: null, q: "" });
  for (const [view, chains] of [["docs", { AB: null }], ["docs", null], ["", { AB: [{ node: "x" }] }], ["_id", { AB: [{ node: "x" }] }]])
    assert.deepEqual(hitTarget("AB", view, chains), lasting);
  // the kernel also answers for an object the view does not show: alone, and of no type that stands at its top
  const alone = (type) => ({ AB: [{ node: "o:ab", type }] }), below = [{ node: "g:1" }, { node: "o:ab", type: "x:Note" }];
  const kinds = kindsOf("x:Page", [{ type: "x:Essay", extends: "x:Article" }, { type: "x:Article", extends: "x:Page" }, { type: "x:Note", extends: null }, null]);
  assert.deepEqual([...kinds].sort(), ["x:Article", "x:Essay", "x:Page"]);
  assert.deepEqual([...kindsOf("x:Page", null)], ["x:Page"]);
  assert.deepEqual(hitTarget("AB", "docs", alone("x:Note"), kinds, ["x:Note"]), lasting);
  for (const [what, ...given] of [["entry type", alone("x:Page"), kinds], ["a type below it", alone("x:Essay"), kinds],
    ["one of several types", alone("x:Note"), kinds, ["x:Note", "x:Page"]], ["under a folder", { AB: below }, kinds], ["view without entry type", alone("x:Note"), null], ["no type named", alone(undefined), kinds]])
    assert.equal(hitTarget("AB", "docs", ...given).a, "docs", what);
});

test("errors of the search are shown in place of the hits", () => {
  const f = (status, error_id, more = {}) => describe({ status, error_id, ...more }, "search");
  assert.deepEqual(f(400, "search.too_many_terms", { description: "Too many.", hint: "Fewer." }), { key: "wiki-search-refused", where: "search", retry: false, text: "Too many.", hint: "Fewer." });
  assert.equal(f(400, "search.bad_cursor").retry, true);
  assert.equal(f(404, "request.unknown_path").key, "wiki-search-missing");
  assert.equal(f(404, "rights.denied").key, "wiki-search-denied");
  assert.equal(f(403).key, "wiki-search-denied");
  assert.deepEqual(f(503, "search.unavailable"), { key: "wiki-search-unavailable", where: "search", retry: true });
  assert.equal(f(429).key, "wiki-error-busy");
  assert.equal(f(500).key, "wiki-error-server");
  assert.equal(f(401).where, "none");
  assert.deepEqual(describe(new TypeError("x"), "search"), { key: "wiki-error-offline", where: "search", retry: true });
});

test("default views: entries in the kernel's order, the types without one, only safe addresses", () => {
  const m = defaultViews({ entries: [
    { type: "mail:Mail", displayName: "Offer", icon: "/v1/ui/modules/mail/icons/mail-open.svg", description: "From **B**",
      fields: [{ label: "Sender", value: "B" }, { label: "Empty", value: null }, { value: "x" }],
      views: [{ aspect: "mail:threads", label: "Threads", href: "#a=mail:threads&n=o:1" }, { aspect: "x", href: "javascript:alert" }, { href: "#a=no:label&n=o:1" }, { aspect: "mail:all", href: "#a=mail:all&n=o:1" }] },
    { type: "tasks:Task", displayName: "", icon: null }, { type: "docs:Doc", general: true }, { displayName: "no type" }] }, ["mail:Mail", "docs:Doc", "tasks:Task"]);
  assert.deepEqual(m.entries.map((e) => e.type), ["mail:Mail", "tasks:Task"]);
  assert.deepEqual(m.rest, ["docs:Doc"]);
  assert.deepEqual(m.entries[0].fields, [{ label: "Sender", value: "B" }]);
  assert.deepEqual(m.entries[0].views, [{ label: "Threads", href: "#a=mail:threads&n=o:1" }, { label: "mail:all", href: "#a=mail:all&n=o:1" }]);
  for (const x of [null, {}, { entries: [] }, { entries: [{ type: "a:B", general: true }] }]) assert.equal(defaultViews(x, []), null);
});

test("icons: only files of a module's icon directory", () => {
  assert.equal(iconPath("/v1/ui/modules/my-mod/icons/a_b-1.svg"), "/v1/ui/modules/my-mod/icons/a_b-1.svg");
  for (const x of [null, 1, "", "https://x.example/v1/ui/modules/m/icons/a.svg", "//x/v1/ui/modules/m/icons/a.svg", "data:image/svg+xml,x",
    '/v1/ui/modules/m/icons/a".svg', "/v1/ui/modules/m/icons/a).svg", "/v1/ui/modules/m/icons/a b.svg", "/v1/ui/modules/m/icons/a\\b.svg",
    "/v1/ui/modules/m/icons/../a.svg", "/v1/ui/modules/%2e%2e/icons/a.svg", "/v1/ui/modules/../icons/a.svg", "/v1/ui/modules/m/icons/x/a.svg",
    "/v1/ui/modules/m/icons/a.png", "/v1/ui/modules/m/a.svg", "/v1/ui/modules/m/icons/a.svg\n"]) assert.equal(iconPath(x), null, String(x));
});
