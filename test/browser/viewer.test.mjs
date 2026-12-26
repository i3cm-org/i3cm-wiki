// The page in a real browser, against an instance filled with test/fixture (see README.md here):
//   I3CM_URL=http://localhost:8090 I3CM_TOKEN=<administrator> I3CM_IDS=ids.json \
//   I3CM_PLAYWRIGHT=<dir of playwright-core> I3CM_CHROMIUM=<browser> node --test test/browser/*.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const { I3CM_URL: base, I3CM_TOKEN: token, I3CM_IDS, I3CM_PLAYWRIGHT, I3CM_CHROMIUM } = process.env;
const { chromium } = createRequire(import.meta.url)(I3CM_PLAYWRIGHT ?? "playwright-core");
const ids = JSON.parse(fs.readFileSync(I3CM_IDS, "utf8"));
const at = (a, n = "", more = "") => `${base}/#p=wiki/main&a=${a}${n && `&n=${n}`}${more}`;
const box = "sample:mailbox", o = (ref) => `o:${ids[ref]}`;
let browser;
const people = {};

/** A browser signed in as a person, through an invitation like any other. */
async function signIn(ref) {
  const inv = await (await fetch(`${base}/v1/invitations`, { method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ account: ids[ref] }) })).json();
  const context = await browser.newContext({ locale: "en-US", viewport: { width: 1200, height: 900 } });
  const r = await context.request.post(`${base}/v1/invitations/redeem`, { headers: { "X-I3cm-Request": "1" }, data: { secret: inv.secret, deviceName: "browser test" } });
  assert.ok(r.ok(), `sign-in of ${ref}: ${r.status()}`);
  return context;
}
/** A new tab at an address, with the requests it makes; ready when the page shows something. */
async function open(who, url, ready = "wiki-viewer h2", timeout = 10_000) {
  const page = await people[who].newPage();
  page.setDefaultTimeout(timeout);
  page.asked = []; page.failed = []; page.errors = []; page.icons = [];
  page.on("request", (r) => page.asked.push(`${r.method()} ${r.url().replace(base, "")}`));
  page.on("request", (r) => { if (r.url().includes("/icons/")) page.icons.push(r.resourceType()); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().includes("/v1/")) page.failed.push(`${r.status()} ${r.url().replace(base, "")}`); });
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.goto(url);
  if (ready) await page.locator(ready).first().waitFor();
  return page;
}
const heading = (page, text) => page.locator("wiki-viewer h2", { hasText: text }).waitFor();
const field = (page) => page.getByRole("searchbox", { name: "Search everywhere" });
/** An entry of the tree beside the page, by its own text; its role is set by the element itself, where Playwright does not see it. */
const entry = (page, name) => page.locator(`xpath=//wiki-viewer//fluent-tree-item[contains(text()[1], "${name}")]`).first();
/** Chooses an entry; the click goes to its own line, not to the middle of what is open below it. */
const choose = (page, name) => entry(page, name).click({ position: { x: 40, y: 8 } });
/** Opens an entry without choosing it. */
const unfold = async (page, name) => { await entry(page, name).focus(); await page.keyboard.press("ArrowRight"); };
const inTree = (page) => page.evaluate(() => !!document.activeElement?.closest("base-aspect-tree"));
/** What the page itself reads of the children of a node; the tree reads them in smaller pages. */
const listed = (page, n) => page.asked.filter((r) => r.includes(`/children?node=${encodeURIComponent(n)}&limit=1000`)).length;
const count = (page, text) => page.locator(".wiki-hit-count", { hasText: text }).waitFor();
const hits = (page) => page.locator(".wiki-hit-list > li");

before(async () => {
  browser = await chromium.launch({ executablePath: I3CM_CHROMIUM });
  for (const p of ["wide", "narrow", "outside", "chief"]) people[p] = await signIn(p);
});
after(() => browser?.close());

test("an object, a folder and the root of a view each show their page without a failed request", async () => {
  const page = await open("wide", at(box, o("page")));
  await page.locator(".wiki-text h1", { hasText: "Guide" }).waitFor();
  assert.equal(await page.locator(".wiki-object-head > button[aria-expanded='false']").count(), 1);
  assert.equal(await page.locator(".wiki-object-body").isVisible(), false);
  // an image is its text, and nobody is asked for the file
  assert.match(await page.locator(".wiki-text").first().textContent(), /a picture/);
  await page.waitForTimeout(300);
  assert.deepEqual(page.asked.filter((r) => r.includes("picture.png")), []);
  assert.deepEqual([page.failed, page.errors], [[], []]);
  const folder = await open("wide", at(box, "g:2026-11-02"));
  await folder.getByText("The entries are in the tree.").waitFor();
  await unfold(folder, "2026-11-02");
  await entry(folder, "Papaya target").waitFor();
  assert.ok(!folder.asked.some((r) => r.includes("/index?node=g")));
  const root = await open("wide", at(box));
  await root.getByText("The entries are in the tree.").waitFor();
  assert.equal(await root.locator("wiki-viewer").getByRole("combobox", { name: "View" }).inputValue(), box);
  assert.deepEqual([folder.failed, root.failed, root.errors], [[], [], []]);
});

test("the text of an object stands there while its files are still on their way", async () => {
  const page = await open("wide", at(box, "g:2026-11-02"));
  let answer; const wait = new Promise((r) => { answer = r; });
  await page.route((url) => url.pathname.endsWith("/children") && url.searchParams.get("node") === o("page") && url.searchParams.get("limit") === "1000", async (route) => { await wait; await route.continue(); });
  await unfold(page, "2026-11-02");
  await choose(page, "Guide");
  await page.locator(".wiki-main article .wiki-body").waitFor();
  await page.getByText("Loading files …").waitFor();
  assert.equal(await page.locator(".wiki-object").count(), 1);
  assert.equal(await page.locator(".wiki-files, .wiki-text").count(), 0);
  assert.ok(await inTree(page), "a choice in the tree leaves the focus there");
  // the reader goes on to the button below the body; nothing moves it or the focus from there
  const source = page.getByRole("button", { name: "Source" });
  await source.focus();
  const place = await source.boundingBox();
  answer();
  await page.locator(".wiki-text h1", { hasText: "Guide" }).waitFor();
  await page.locator(".wiki-files").waitFor();
  assert.equal(await page.getByText("Loading files …").count(), 0);
  assert.deepEqual(await source.boundingBox(), place);
  assert.ok(await source.evaluate((e) => e === document.activeElement));
  assert.equal(listed(page, o("page")), 1);
  assert.deepEqual([page.failed, page.errors], [[], []]);
});

test("links: by path with an address of their own, dead and unreadable alike, by id on a click", async () => {
  for (const [who, readable] of [["wide", true], ["narrow", false]]) {
    const page = await open(who, at(box, o("page")));
    await page.locator(".wiki-dead", { hasText: "no such node" }).waitFor();
    const text = page.locator(".wiki-text");
    assert.equal(await text.locator("a", { hasText: "target path" }).getAttribute("href"), `#p=wiki/main&a=${box}&n=${o("target")}`);
    const plans = [ids.plan1, ids.plan2].sort();
    assert.equal(await text.locator("a", { hasText: "second plan" }).getAttribute("href"), `#p=wiki/main&a=${box}&n=o:${plans[1]}`);
    const secret = text.locator("a", { hasText: "secret path" });
    if (readable) assert.equal(await secret.getAttribute("href"), `#p=wiki/main&a=${box}&n=${o("sealed")}`);
    else {
      const looks = (l) => l.evaluate((e) => [e.className, e.hasAttribute("href"), e.lastElementChild?.textContent]);
      assert.deepEqual(await looks(secret), await looks(page.locator(".wiki-dead", { hasText: "no such node" })));
    }
    assert.match(await text.textContent(), /\[\[code\]\]/);
    assert.equal(await text.locator("a", { hasText: "outside" }).getAttribute("target"), "_blank");
    await text.getByText("the target", { exact: true }).click();
    await heading(page, "Papaya target");
    assert.ok(page.url().endsWith(`&a=${box}&n=${o("target")}`));
    // an object of another type does not stand in this view: its lasting address, with its files
    await page.goBack();
    await page.locator(".wiki-text").getByText("not in this view", { exact: true }).click();
    await heading(page, "Notebook");
    assert.ok(page.url().endsWith(`&a=_id&n=${o("plain")}`));
    // told by its type, not because something could not be had
    assert.equal(page.asked.filter((r) => r.endsWith("/v1/types")).length, 1);
    assert.deepEqual(page.failed, []);
    await page.locator(".wiki-files button", { hasText: "plain" }).waitFor();
    // not there and not readable, by id: the same page
    const said = [];
    for (const name of ["unreadable", "dead"]) {
      if (name === "unreadable" && readable) continue;
      const lost = await open(who, at(box, o("page")), ".wiki-text h1");
      await lost.locator(".wiki-text").getByText(name, { exact: true }).click();
      await lost.getByText("Not found.").waitFor();
      said.push(await lost.locator(".wiki-main").textContent());
    }
    assert.equal(new Set(said).size, 1);
  }
});

test("a link by id opens in a new tab, at the lasting address of the object", async () => {
  const page = await open("wide", at(box, o("page")), ".wiki-text h1");
  const seen = page.url(), link = page.locator(".wiki-text").getByText("the target", { exact: true });
  assert.equal(await link.getAttribute("href"), `#p=wiki/main&a=_id&n=${o("target")}`);
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click({ modifiers: ["ControlOrMeta"] })]);
  await heading(tab, "Papaya target");
  assert.ok(tab.url().endsWith(`&a=_id&n=${o("target")}`));
  assert.equal(page.url(), seen);
  assert.ok(!page.asked.some((r) => r.endsWith("/locate")), "without looking for it");
  assert.deepEqual([page.failed, page.errors], [[], []]);
});

test("files are downloaded, never opened as a page; Markdown files of a node stand below its body", async () => {
  const page = await open("wide", at("_type", o("corpus")));
  const seen = page.url();
  const [download] = await Promise.all([page.waitForEvent("download"), page.locator(".wiki-files button", { hasText: "drawing.svg" }).click()]);
  assert.equal(download.suggestedFilename(), "drawing.svg");
  assert.equal(page.url(), seen);
  const two = await open("wide", at("_type", o("page")));
  await two.locator("section.wiki-text h1").waitFor();
  const folded = two.locator("details.wiki-text");
  assert.equal(await folded.count(), 1);
  const files = () => two.asked.filter((r) => r.includes("/file?")).length;
  assert.equal(files(), 1);
  await folded.locator("summary").click();
  await folded.locator("h1").waitFor();
  assert.equal(files(), 2);
  await folded.locator("summary").click(); await folded.locator("summary").click();
  assert.equal(files(), 2);
});

test("hostile text runs nothing, brings no forbidden element and fetches nothing", async () => {
  for (const view of [box, "_type"]) {
    const page = await open("wide", at(view, o("corpus")));
    await page.locator(".wiki-text table").waitFor();
    assert.match(await page.locator(".wiki-text").first().textContent(), /a drawing/);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__ran), undefined);
    assert.equal(await page.locator(".wiki-text").first().locator("script, img, svg, iframe, object, [onerror], [onload], a[href^='javascript']").count(), 0);
    assert.ok(!page.asked.some((r) => /\/(x|picture\.png)$/.test(r)), page.asked.join("\n"));
    assert.deepEqual(page.asked.filter((r) => /^\w+ https?:/.test(r)), []);
    assert.equal(await page.locator(".wiki-text ol").getAttribute("start"), "5");
    assert.match(await page.locator(".wiki-text pre code").textContent(), /\[\[x\]\]/);
  }
});

test("what a person may not read does not exist; the page is listed only for readers of the wiki", async () => {
  const page = await open("narrow", at("_id", o("secret")), "wiki-viewer");
  await page.getByText("Not found.").waitFor();
  assert.ok(!(await page.locator("wiki-viewer").textContent()).includes("Kiwano"));
  // the administrator holds no profile of the wiki
  for (const [who, listed] of [["wide", 1], ["narrow", 1], ["outside", 0], ["chief", 1]]) {
    const home = await open(who, base, null);
    // the header names the person once the frame knows who is signed in and which pages it lists
    await home.locator("header #user", { hasText: /\S/ }).waitFor();
    await home.waitForTimeout(500);
    assert.equal(await home.locator("header [data-key='wiki/main']").count(), listed, who);
  }
});

test("an earlier version shows its values and a band; without the right to earlier versions it is not visible", async () => {
  const list = await (await people.wide.request.get(`${base}/v1/objects/${ids.versions}/versions`)).json();
  const first = list[0].version;
  const page = await open("wide", at(box, o("versions"), `&v=${first}`));
  await page.getByText(`State of version ${first}`).waitFor();
  assert.match(await page.locator(".wiki-object").textContent(), /First subject/);
  assert.ok(page.url().endsWith(`&v=${first}`));
  const other = await open("narrow", at(box, o("versions"), `&v=${first}`), "wiki-viewer");
  await other.getByText("This version is not visible.").waitFor();
  assert.ok(!(await other.locator("wiki-viewer").textContent()).includes("First subject"));
});

test("the tree leads: a node, a link, another view, Back; the page is never built anew", async () => {
  const page = await open("wide", at(box, "g:2026-11-02"));
  const viewer = page.locator("wiki-viewer"), views = viewer.getByRole("combobox", { name: "View" });
  await viewer.evaluate((e) => { e.mark = 1; });
  const steps = () => page.evaluate(() => history.length), before = await steps();
  assert.equal(await viewer.locator(".wiki-page").getByRole("combobox").count(), 0);
  await unfold(page, "2026-11-02");
  await choose(page, "Guide");
  await heading(page, "Guide");
  assert.ok(page.url().endsWith(`&a=${box}&n=${o("page")}`));
  assert.ok(await inTree(page));
  await viewer.locator(".wiki-said", { hasText: "Guide" }).waitFor({ state: "attached" });
  // a link in the text moves the tree and takes the focus to the heading
  await page.locator(".wiki-text").getByText("the target", { exact: true }).click();
  await heading(page, "Papaya target");
  await page.waitForFunction(() => document.activeElement?.tagName === "H2");
  await page.waitForFunction((e) => e.selected, await entry(page, "Papaya target").elementHandle());
  assert.equal(await steps(), before + 2, "one entry in the history for each step");
  const shared = page.url();
  await views.selectOption("_type");
  await page.waitForFunction(() => /&a=_type$/.test(location.hash));
  await page.getByText("The entries are in the tree.").waitFor();
  assert.equal(await steps(), before + 3);
  await page.goBack(); await heading(page, "Papaya target");
  assert.equal(await views.inputValue(), box);
  await page.goBack(); await heading(page, "Guide");
  await page.goBack(); await heading(page, "2026-11-02");
  await page.goForward(); await heading(page, "Guide");
  // the focus is not lost with the heading it stood on
  await viewer.locator("h2").first().focus();
  await page.goBack(); await heading(page, "2026-11-02");
  await page.waitForFunction(() => document.activeElement?.tagName === "H2");
  assert.equal(await viewer.evaluate((e) => e.mark), 1);
  assert.equal(await page.locator("#module-errors").textContent().then((s) => s.trim()), "");
  assert.deepEqual([page.failed, page.errors], [[], []]);
  await heading(await open("wide", shared), "Papaya target");
  await heading(await open("wide", at("_id", o("target"))), "Papaya target");
});

test("without a view in the address the page opens the one last used, in the tree as well", async () => {
  const first = await open("wide", at(box));
  const view = (page) => page.locator("wiki-viewer").getByRole("combobox", { name: "View" });
  await view(first).selectOption("_type");
  await first.waitForFunction(() => Object.entries(localStorage).some(([k, v]) => k.startsWith("i3cm.wiki.") && k.endsWith(".aspect") && v === "_type"));
  const page = await open("wide", `${base}/#p=wiki/main`);
  await page.waitForFunction(() => location.hash === "#p=wiki/main&a=_type&n=");
  assert.equal(await view(page).inputValue(), "_type");
  // neither the page nor the tree added a step: Back leaves the page
  assert.equal(await page.evaluate(() => history.length), await first.evaluate(() => history.length) - 1);
  // a link says which view it means
  assert.equal(await view(await open("wide", at(box))).inputValue(), box);
  assert.deepEqual([page.failed, page.errors], [[], []]);
});

test("a file chosen in the tree or named in the address is shown at its node and not downloaded", async () => {
  const page = await open("wide", at(box, o("corpus")));
  const loads = []; page.on("download", (d) => loads.push(d.suggestedFilename()));
  await unfold(page, "Corpus");
  await choose(page, "mail.eml");
  await page.locator(".wiki-files button[aria-current='true']", { hasText: "mail.eml" }).waitFor();
  assert.ok(page.url().endsWith("&f=mail.eml"));
  await heading(page, "Corpus");
  // a Markdown file the page folds; the view by type lists it
  const two = await open("wide", at("_type", o("page"), "&f=mail.md"));
  await two.locator("details.wiki-text[open] h1", { hasText: "Guide" }).waitFor();
  const lost = await open("wide", at(box, o("page"), "&f=nothing.pdf"));
  await lost.getByText("The file named in the address is not here.").waitFor();
  await heading(lost, "Guide");
  await page.waitForTimeout(300);
  assert.deepEqual([loads, page.errors, two.errors, lost.errors], [[], [], [], []]);
});

test("the files of a node with more than 1000 entries are looked for over several pages of the listing", async () => {
  // the kernel takes some milliseconds for each entry
  const page = await open("wide", at(box, "g:2026-11-04"), "wiki-viewer h2", 60_000);
  await page.getByText("The entries are in the tree.").waitFor();
  assert.equal(listed(page, "g:2026-11-04"), 2);
  assert.equal(await page.getByText("Shortened:").count(), 0);
});

test("the kernel lists the page with its icon and serves the file without a token", async () => {
  const pages = await (await people.wide.request.get(`${base}/v1/ui/pages`)).json();
  const icon = pages.find((p) => p.module === "wiki" && p.name === "main").icon;
  assert.equal(icon, "/v1/ui/modules/wiki/icons/wiki.svg");
  const r = await fetch(base + icon);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /viewBox="0 0 24 24"/);
});

test("search: from three characters, with name, type and marked passage; pages without doubles", async () => {
  const page = await open("wide", at(box, o("target")));
  await field(page).pressSequentially("ki", { delay: 20 });
  await page.waitForTimeout(400);
  assert.ok(!page.asked.some((r) => r.includes("/v1/search")));
  await field(page).pressSequentially("w");
  await count(page, "26 hits");
  assert.equal(await hits(page).count(), 20);
  const first = hits(page).first();
  assert.match(await first.textContent(), /Kiwano.*sample:Mail/s);
  assert.equal(await first.locator("mark").first().textContent(), "Kiwano");
  // the addresses change once more when the kernel has told where the hits are in this view
  const placed = () => page.waitForFunction((v) => [...document.querySelectorAll(".wiki-hit-list a")].every((a) => a.getAttribute("href").includes(v)), `a=${box}`);
  await placed();
  await page.getByRole("button", { name: "More hits" }).click();
  await hits(page).nth(25).waitFor();
  await placed();
  const targets = await page.locator(".wiki-hit-list a").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  assert.equal(new Set(targets).size, 26);
  assert.equal(await page.getByRole("button", { name: "More hits" }).count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("href")), targets[20]);
  assert.deepEqual(page.failed, []);
});

test("search: a word only in a type without a default view; nothing of what may not be read", async () => {
  const page = await open("wide", at(box, o("target")));
  await field(page).fill("tamarillo");
  await count(page, "No hits");
  const located = Promise.all(["/locate", "/v1/types"].map((end) => page.waitForResponse((r) => r.url().endsWith(end)).then((r) => r.finished())));
  await page.getByRole("button", { name: "Search all types" }).click();
  // the answers that decide about the place in the view must be there before the click
  await located;
  await count(page, "1 hit (in all types)");
  await page.waitForTimeout(300);
  assert.equal(await hits(page).first().locator(".wiki-icon:not(.wiki-icon-none)").count(), 0);
  assert.equal(await hits(page).first().locator("a").getAttribute("href"), `#p=wiki/main&a=_id&n=${o("plain")}`);
  await hits(page).first().locator("a").click();
  await heading(page, "Notebook");
  // the view shown has no such object: its lasting address, where its text can be opened
  assert.match(page.url(), /&a=_id&/);
  await page.locator(".wiki-files button", { hasText: "plain" }).waitFor();
  const other = await open("narrow", at(box, "", "&q=kiwano"), ".wiki-hits");
  await count(other, "25 hits");
  await field(other).fill("kiwano secret");
  await count(other, "No hits");
});

test("search in the address: one entry in the history, Back, Escape, a new tab", async () => {
  const page = await open("wide", at(box, o("target")));
  const before = await page.evaluate(() => history.length);
  await field(page).pressSequentially("kiwano note", { delay: 200 });
  await count(page, "25 hits");
  assert.equal(await page.evaluate(() => history.length), before + 1);
  assert.match(page.url(), /&q=kiwano(%20|\+| )note/);
  const same = await open("wide", page.url(), ".wiki-hits");
  await count(same, "25 hits");
  await hits(page).first().locator("a").click();
  await heading(page, "Kiwano note");
  await page.goBack(); await count(page, "25 hits");
  await page.goBack(); await heading(page, "Papaya target");
  assert.ok(!page.url().includes("q="));
  await field(page).fill("kiwano"); await count(page, "26 hits");
  await field(page).press("Escape");
  await heading(page, "Papaya target");
  assert.ok(!page.url().includes("q="));
  const all = await open("wide", at(box, "", "&q=tamarillo&all=1"), ".wiki-hits");
  await count(all, "1 hit (in all types)");
});

test("default view: icon, name and type in the first line; description, further type and views below it", async () => {
  const page = await open("wide", at(box, o("both")));
  const head = page.locator(".wiki-object-head > button").first();
  assert.equal(await head.locator(".wiki-icon:not(.wiki-icon-none)").count(), 1);
  assert.match(await head.textContent(), /Lucuma both.*sample:Mail/s);
  assert.match(await page.locator(".wiki-object-head").textContent(), /sample:Document/);
  assert.equal(await head.locator("button, a").count(), 0);
  if (await head.getAttribute("aria-expanded") === "false") await head.click();
  const body = page.locator(".wiki-object-body");
  assert.equal(await body.locator(".wiki-description strong").textContent(), "ada@example.org");
  assert.equal(await body.locator(".wiki-description a").count(), 0);
  assert.equal(await body.getByRole("link", { name: "Mails by recipient" }).count() + await body.getByRole("link", { name: "Mailbox" }).count() > 0, true);
  const none = await open("wide", at("_id", o("plain")));
  await heading(none, "Notebook");
  assert.equal(await none.locator(".wiki-object .wiki-icon:not(.wiki-icon-none)").count(), 0);
  // the fixture freezes this one
  assert.equal(await none.locator(".wiki-object-head .wiki-frozen").count(), 1);
  assert.equal(await page.locator(".wiki-object-head .wiki-frozen").count(), 0);
  assert.deepEqual([page.failed, none.failed], [[], []]);
});

test("an object opens in the application by a link in the object view, Back returns to the wiki", async () => {
  const page = await open("wide", at(box, o("target")));
  const head = page.locator(".wiki-object-head > button").first();
  if (await head.getAttribute("aria-expanded") === "false") await head.click();
  const link = page.locator(".wiki-object-body").getByRole("link", { name: "Open object" });
  const href = await link.getAttribute("href");
  assert.equal(href, `#a=_id&n=o:${ids.target.toLowerCase()}`);
  await link.click();
  // the frame's own view of the object, in place of the wiki page
  await page.locator("#title", { hasText: "Papaya target" }).waitFor();
  assert.equal(await page.locator("wiki-viewer").isVisible(), false);
  // a later frame may lead on to an address of its own for objects
  const shown = [href, `#o=${ids.target.toLowerCase()}`];
  assert.ok(shown.includes(decodeURIComponent(new URL(page.url()).hash)), page.url());
  await page.goBack();
  await heading(page, "Papaya target");
  assert.ok(page.url().endsWith(`&a=${box}&n=${o("target")}`));
  const tab = await open("wide", `${base}/${href}`, null);
  await tab.locator("#title", { hasText: "Papaya target" }).waitFor();
  assert.deepEqual([page.errors, tab.errors], [[], []]);
});

test("below a frozen object: what it points to in its state then, with the way to the state of today", async () => {
  const page = await open("wide", at("_type", o("done")));
  await unfold(page, "Frozen task");
  await choose(page, "concerns");
  await heading(page, "concerns");
  await unfold(page, "concerns");
  await choose(page, "Paper as frozen");
  await heading(page, "Paper as frozen");
  assert.ok(page.url().endsWith(`&n=p:${ids.done}:${ids.moving}`));
  const band = page.locator(".wiki-band");
  assert.match(await band.textContent(), /As it was when .Frozen task. was frozen/);
  assert.match(await page.locator(".wiki-object").textContent(), /Paper as frozen.*Version/s);
  assert.ok(!(await page.locator(".wiki-main").textContent()).includes("Paper of today"));
  assert.equal(await page.locator(".wiki-versions-button, .wiki-frozen").count(), 0);
  // only whether it can be read today; it can, so the link stays
  const today = () => page.asked.filter((r) => r.includes(`/v1/objects/${ids.moving}`));
  await page.waitForTimeout(300);
  assert.deepEqual(today(), [`GET /v1/objects/${ids.moving}`]);
  await band.getByRole("link", { name: "to the current state" }).click();
  await heading(page, "Paper of today");
  assert.equal(await page.locator(".wiki-band").count(), 0);
  assert.equal(await page.locator(".wiki-versions-button").count(), 1);
  assert.deepEqual([page.failed, page.errors], [[], []]);
  // in a view of a module, below a folder: an attachment of a frozen mail
  const mail = await open("wide", at(box, o("held")));
  await unfold(mail, "Held mail");
  await unfold(mail, "Attachments");
  await choose(mail, "enclosed.txt");
  await heading(mail, "enclosed.txt");
  assert.match(await mail.locator(".wiki-band").textContent(), /As it was when .*Held mail. was frozen/);
  assert.match(await mail.locator(".wiki-object").textContent(), /enclosed\.txt.*sample:MailAttachment/s);
  assert.deepEqual([mail.failed, mail.errors], [[], []]);
});

test("below a frozen object: a target deleted since is shown as it was, without a link to today", async () => {
  const page = await open("wide", at("_type", o("done")));
  await unfold(page, "Frozen task");
  await unfold(page, "concerns");
  await choose(page, "Paper deleted later");
  await heading(page, "Paper deleted later");
  assert.ok(page.url().endsWith(`&n=p:${ids.done}:${ids.gone}`));
  const band = page.locator(".wiki-band");
  await band.getByText("the current state cannot be read").waitFor();
  assert.match(await band.textContent(), /As it was when .Frozen task. was frozen/);
  assert.doesNotMatch(await band.textContent(), /deleted/i);
  assert.equal(await page.getByRole("link", { name: "to the current state" }).count(), 0);
  assert.match(await page.locator(".wiki-object").textContent(), /Paper deleted later.*Version/s);
  assert.deepEqual([page.failed, page.errors], [[`404 /v1/objects/${ids.gone}`], []]);
});

// the answer about today is held back and made up here, to see the change while the reader looks on
test("below a frozen object: a text stands in place of the link when the current state cannot be read", async () => {
  const today = `/v1/objects/${ids.moving}`, unavailable = "the current state cannot be read";
  /** The node, reached from the folder that lists it, with the answer about today held back until `answer`. */
  const visit = async () => {
    const page = await open("wide", at("_type", o("done")));
    await unfold(page, "Frozen task");
    await unfold(page, "concerns");
    await entry(page, "Paper as frozen").waitFor();
    let answer; const wait = new Promise((r) => { answer = r; });
    await page.route((url) => url.pathname === today, async (route) => { await wait; await route.fulfill({ status: 404, json: { error_id: "object.not_found", description: "object not found", params: {} } }); });
    await choose(page, "Paper as frozen");
    await heading(page, "Paper as frozen");
    return { page, answer, band: page.locator(".wiki-band"), link: page.getByRole("link", { name: "to the current state" }) };
  };
  const { page, answer, band, link } = await visit();
  assert.match(await band.textContent(), /As it was when .Frozen task. was frozen — to the current state/);
  assert.match(await page.locator(".wiki-object").textContent(), /Paper as frozen.*Version/s);
  await link.focus();
  answer();
  await band.getByText(unavailable).waitFor();
  assert.equal(await link.count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), unavailable);
  assert.doesNotMatch(await band.textContent(), /deleted/i);
  assert.deepEqual([page.failed, page.errors], [[`404 ${today}`], []]);
  // the id is text to copy, not a link
  const head = page.locator(".wiki-object-head > button").first();
  if (await head.getAttribute("aria-expanded") === "false") await head.click();
  assert.equal(await page.locator(".wiki-object-body code", { hasText: ids.moving }).count(), 1);
  assert.equal(await page.locator(".wiki-object-body a").count(), 0);
  // whoever stands elsewhere is not moved
  const other = await visit();
  other.answer();
  await other.band.getByText(unavailable).waitFor();
  assert.ok(await inTree(other.page));
  // its own address says no more than that of any object that is not there
  const own = await open("wide", at("_id", o("gone")), "wiki-viewer");
  await own.getByText("Not found.").waitFor();
});

test("a folder opened by its address in a new tab is shown, and the frame reports no error", async () => {
  const page = await open("wide", at("_type", `f:${ids.done}:concerns`));
  await heading(page, "concerns");
  await page.getByText("The entries are in the tree.").waitFor();
  await page.waitForTimeout(500);
  assert.deepEqual(page.errors, []);
  assert.deepEqual([page.failed, (await page.locator("#module-errors").textContent()).trim()], [[], ""]);
});

test("the frame draws the icon of the wiki page", async () => {
  const page = await open("wide", at("_type", o("plain")));
  const icon = page.locator(".page-icon").first();
  await icon.waitFor({ state: "attached" });
  assert.match(await icon.evaluate((e) => e.style.getPropertyValue("--page-icon")), /url\(/);
  assert.deepEqual([page.failed, page.errors], [[], []]);
});

test("drones are listed the page only with the profile of the wiki", async () => {
  for (const [name, more, listed] of [["without", [], 0], ["with", ["wiki:reader"], 1]]) {
    const made = await (await fetch(`${base}/v1/drones`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `${name}-${Date.now()}`, profiles: ["base:reader", ...more], ttl: 1 }) })).json();
    const pages = await (await fetch(`${base}/v1/ui/pages`, { headers: { Authorization: `Bearer ${made.token.token}` } })).json();
    assert.equal(pages.filter((p) => p.module === "wiki").length, listed, name);
  }
});

test("icons are masks in the colour of the text, light and dark, and never fetched by script", async () => {
  const colours = new Set();
  for (const colorScheme of ["light", "dark"]) {
    const page = await open("wide", at(box, "", "&q=kiwano"), ".wiki-hits");
    // the frame reads the scheme when it starts
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await count(page, "26 hits");
    const icon = page.locator(".wiki-hit-list .wiki-icon").first();
    const css = await icon.evaluate((e) => { const s = getComputedStyle(e); return { mask: s.maskImage || s.webkitMaskImage, back: s.backgroundColor, text: s.color, hidden: e.getAttribute("aria-hidden"), width: e.getBoundingClientRect().width }; });
    assert.match(css.mask, /\/v1\/ui\/modules\/sample\/icons\/mail\.svg/);
    assert.equal(css.back, css.text); assert.equal(css.hidden, "true"); assert.ok(css.width > 8);
    colours.add(css.text);
    assert.ok(page.icons.length > 0 && page.icons.every((kind) => kind === "image"), page.icons.join());
    assert.equal(await page.locator(".wiki-page").locator("svg, img, object, iframe, use").count(), 0);
  }
  assert.equal(colours.size, 2, "the frame has two schemes, and the icon follows");
});

test("keyboard and screen reader: the search and the object view without a mouse", async () => {
  const page = await open("wide", at(box, o("target")));
  await field(page).focus();
  await page.keyboard.type("kiwano", { delay: 30 });
  await count(page, "26 hits");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("type")), "search");
  const tree = await page.locator("wiki-viewer").ariaSnapshot();
  assert.match(tree, /search "Search everywhere"/);
  assert.match(tree, /status: 26 hits/);
  assert.match(tree, /combobox "View"/);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Close search");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.closest(".wiki-hit-list li") === document.querySelector(".wiki-hit-list li") && !!document.activeElement.closest(".wiki-hit-list")), true);
  await page.keyboard.press("Enter");
  await heading(page, "Kiwano note");
  await page.waitForFunction(() => document.activeElement?.tagName === "H2");
  await page.keyboard.press("Tab");
  // open or folded is remembered per person: the key turns it round, whatever it was
  const open_ = () => page.locator(".wiki-object-head > button").first().getAttribute("aria-expanded");
  const was = await open_();
  await page.keyboard.press("Enter");
  assert.equal(await open_(), was === "true" ? "false" : "true");
  await field(page).focus(); await page.keyboard.type("kiwano"); await count(page, "26 hits");
  await page.keyboard.press("Escape");
  assert.equal(await field(page).inputValue(), "");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("type")), "search");
  await page.keyboard.press("Escape");
  assert.notEqual(await page.evaluate(() => document.activeElement?.getAttribute("type")), "search");
  await field(page).focus(); await page.keyboard.type("kiwano"); await count(page, "26 hits");
  await page.getByRole("button", { name: "Close search" }).press("Enter");
  await page.waitForFunction(() => document.activeElement?.tagName === "H2" && !location.hash.includes("q="));
  assert.equal(await field(page).inputValue(), "");
});
