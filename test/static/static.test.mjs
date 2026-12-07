// Static checks of the module's browser files:
//   node --test test/static/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../i3cm");
const ui = fs.readdirSync(path.join(root, "ui")).map((f) => [f, fs.readFileSync(path.join(root, "ui", f), "utf8")]);
const keysOf = (f) => new Set(fs.readFileSync(path.join(root, "i18n", f), "utf8").split("\n").map((l) => l.split("=")[0].trim()).filter(Boolean));

test("the template holds only the component", () => {
  const html = fs.readFileSync(path.join(root, "ui", "wiki.html"), "utf8").trim();
  assert.match(html, /^<template data-page="wiki"[^>]*><wiki-viewer><\/wiki-viewer><\/template>$/);
  assert.doesNotMatch(html, /<script|style=|\son[a-z]+=/i);
});

test("no other HTML assignment, no dialog boxes, imports only @i3cm/ui and own files", () => {
  for (const [f, src] of ui.filter(([f]) => f.endsWith(".ts"))) {
    assert.doesNotMatch(src, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/, f);
    assert.doesNotMatch(src, /\b(alert|confirm|prompt)\s*\(/, f);
    for (const m of src.matchAll(/^import\s[^"]*"([^"]+)"/gm)) assert.ok(m[1] === "@i3cm/ui" || m[1].startsWith("./"), `${f}: ${m[1]}`);
  }
});

test("colours only as fallbacks of the frame's variables", () => {
  for (const [f, src] of ui) {
    const bare = src.replace(/var\(--[A-Za-z0-9-]+,\s*#[0-9a-f]{3,8}\)/gi, "");
    assert.doesNotMatch(bare, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, f);
  }
});

test("every text key used exists in both languages", () => {
  const en = keysOf("en.ftl"), de = keysOf("de.ftl");
  assert.deepEqual([...en].sort(), [...de].sort());
  const used = new Set();
  for (const [, src] of ui) for (const m of src.matchAll(/(?:\bt\(|key:\s*|notice\s*=\s*)"(wiki-[a-z-]+)"/g)) used.add(m[1]);
  assert.ok(used.size > 20);
  for (const k of used) assert.ok(en.has(k), `missing text ${k}`);
});
