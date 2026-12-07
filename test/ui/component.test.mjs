// Component test of <wiki-viewer> with the frame's minimal DOM and fake api (no browser):
//   I3CM_FRAME_UI=<frame>/ui node --experimental-strip-types --import ./test/ui/frame-hook.mjs --test test/ui/*.test.mjs
// Skipped without I3CM_FRAME_UI. Rendering, links and focus are checked in the browser tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ui = process.env.I3CM_FRAME_UI;
const skip = ui ? false : "set I3CM_FRAME_UI to the frame's ui/ directory";
const { installDom } = ui ? await import(pathToFileURL(path.join(ui, "lib", "testing.js")).href) : {};
installDom?.();

test("the module loads against the frame and defines <wiki-viewer>", { skip }, async () => {
  globalThis.location ??= { hash: "#p=wiki&a=docs&n=o%3A1" };
  globalThis.window ??= { addEventListener() {} };
  const mod = await import("../../i3cm/ui/wiki.ts");
  assert.equal(typeof mod.WikiViewer, "function");
  assert.ok(customElements.get("wiki-viewer"));
});
