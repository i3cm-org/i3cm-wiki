// Logic of the wiki page without a browser:
//   node --experimental-strip-types --test test/ui/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAddress, formatAddress, objectAddress } from "../../i3cm/ui/address.ts";
import { parseView, parseFrontMatter, get } from "../../i3cm/ui/frontmatter.ts";
import { classify, walk, named } from "../../i3cm/ui/links.ts";
import { describe } from "../../i3cm/ui/errors.ts";
import { buildModel, typeInfo, showValue } from "../../i3cm/ui/object-view-model.ts";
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
