// Static checks of the module's browser files:
//   node --test test/static/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../i3cm");
const ui = fs.readdirSync(path.join(root, "ui"), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).map((f) => [f, fs.readFileSync(path.join(root, "ui", f), "utf8")]);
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

test("the routes of the views are named in one file", () => {
  assert.deepEqual(ui.filter(([f, src]) => f.endsWith(".ts") && src.includes("/v1/aspects")).map(([f]) => f), ["reads.ts"]);
});

test("the content of a node knows neither the address bar nor the navigation around it", () => {
  assert.doesNotMatch(new Map(ui).get("content.ts"), /location|history\.|base-aspect-tree|wiki-(tree|page|files)/);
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

test("the repository carries no internal references: no requirement numbers, no decision records of other repositories, no private hosts", () => {
  const top = path.resolve(import.meta.dirname, "../..");
  const self = path.resolve(import.meta.filename);
  const files = [];
  const walkDir = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".") && e.name !== ".github") continue;
      if (e.name === "node_modules") continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walkDir(p);
      else if (/\.(ts|mjs|js|md|ftl|html|yml|json)$/.test(e.name) && p !== self) files.push(p);
    }
  };
  walkDir(top);
  // requirement numbers, decision records of other repositories, private host names, paths of test machines
  const bad = /\b(?:W|A|K|L|M|SB|SW|S4)-[0-9]{2,3}[a-z]?\b|\b(?:DEC|SPEC|IDEA)-[0-9]{3}\b|\.home\b|\/opt\//;
  for (const f of files) {
    const lines = fs.readFileSync(f, "utf8").split("\n");
    lines.forEach((l, i) => assert.doesNotMatch(l, bad, `${path.relative(top, f)}:${i + 1}`));
  }
});

test("the icon of the page is drawn for the frame's mask, and the manifest names the kernel that knows it", () => {
  const manifest = fs.readFileSync(path.join(root, "module.ts"), "utf8");
  const icon = manifest.match(/icon: "([^"]+)"/)?.[1];
  const svg = fs.readFileSync(path.join(root, "ui", "icons", icon), "utf8");
  assert.match(svg, /^<svg [^>]*viewBox="0 0 24 24"/);
  const colors = [...svg.matchAll(/(?:fill|stroke)="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(colors.length && colors.every((c) => c === "none" || c === "currentColor"), colors.join(" "));
  assert.match(manifest, /minKernel: "0\.13\.0-alpha\.3"/);
});
