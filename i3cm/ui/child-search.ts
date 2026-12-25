// The search among the children of one node: a field above their list, answered by the kernel, so that
// it also reaches what the list leaves out. Pure functions first, then the part of the page.
import * as ui from "@i3cm/ui";
import { describe, lostMarker } from "./errors.ts";
import type { Child } from "./links.ts";
import { nextMarker, WAIT, type Note } from "./search.ts";

const { el } = ui as unknown as { el: (tag: string, attrs?: Record<string, unknown> | null, ...kids: unknown[]) => HTMLElement };

/** Entries from which a list has the field; characters from which typing searches; per page; requests in a row. */
export const FROM = 20, TYPED_CHILDREN = 2, FOUND = 100, IN_A_ROW = 5;

/** Whether a list has the field: long or shortened, and with an object in it, as the kernel finds only these. */
export function hasSearch(kids: Child[], truncated = false): boolean {
  // shortened before anything that may be read: nobody knows what follows
  if (truncated && !kids.length) return true;
  // a file carries the id of the object that holds it
  return (truncated || kids.length >= FROM) && kids.some((k) => !!k.id && !k.file);
}

/** The path of one page of finds. */
export function childSearchPath(aspect: string, node: string, q: string, after: string | null = null): string {
  const p = new URLSearchParams({ node, q: q.trim(), prefix: "true", limit: String(FOUND) });
  if (after) p.set("after", after);
  return `/v1/aspects/${encodeURIComponent(aspect)}/children?${p}`;
}

/** The line above the finds. "more": the kernel has not read to the end; "stuck": it does not go on. */
export function foundLine(n: number, state: "end" | "more" | "stuck"): Note {
  if (state === "stuck") return n ? { key: "wiki-find-count-stuck", args: { n } } : { key: "wiki-find-stuck" };
  if (state === "more") return n ? { key: "wiki-find-count-more", args: { n } } : { key: "wiki-find-none-yet" };
  return n ? { key: "wiki-find-count", args: { n } } : { key: "wiki-find-none" };
}

type Options = {
  api: (path: string, init?: RequestInit) => Promise<Response>;
  t: (key: string, args?: Record<string, unknown>) => string;
  aspect: string;
  node: string;
  /** What stands there without a search. */
  list: HTMLElement;
  /** One found node as an entry of the list. */
  item: (k: Child) => HTMLElement;
  /** Whether a node belongs into the list. */
  shown: (k: Child) => boolean;
  /** The session has ended. */
  signedOut: () => void;
};

/** The field and what it finds. `stop` gives up what is asked for; nothing found is shown after it. */
export function childSearch(o: Options): { element: HTMLElement; stop: () => void } {
  const { t } = o;
  let timer: ReturnType<typeof setTimeout> | null = null, abort: AbortController | null = null;
  let asked = 0, sent = "", failedLast = false, next: string | null = null, button: HTMLElement | null = null;
  const listed = new Set<string>();

  const input = el("input", { type: "search", maxlength: "1024", autocomplete: "off", oninput: () => typed(), onkeydown: (ev: KeyboardEvent) => key(ev) }) as HTMLInputElement;
  // seen only: the status line tells the outcome
  const running = el("span", { class: "wiki-muted", hidden: true }, t("wiki-find-running"));
  const form = el("form", { class: "wiki-search", role: "search", "aria-label": t("wiki-find"), onsubmit: (ev: Event) => {
    ev.preventDefault();
    if (input.value.trim()) begin();
  } }, el("label", {}, t("wiki-find"), " ", input), running);
  // never hidden: a live region that appears together with its text is not always announced
  const count = el("p", { role: "status", tabindex: "-1" });
  const found = el("ul", { "aria-label": t("wiki-search-hits") });
  const foot = el("div");
  const results = el("div", { class: "wiki-found", hidden: true }, el("p", { class: "wiki-muted" }, t("wiki-find-only-objects")), found, foot);
  const box = el("div", { "aria-busy": "false" }, count, results, o.list);

  const busy = (on: boolean) => { box.setAttribute("aria-busy", String(on)); running.hidden = !on; };
  const giveUp = () => {
    if (timer != null) clearTimeout(timer);
    timer = null;
    abort?.abort();
    abort = null;
    asked++;
    busy(false);
  };
  /** Back to the list. */
  const end = () => {
    giveUp();
    sent = ""; next = null;
    listed.clear();
    count.replaceChildren(); found.replaceChildren(); foot.replaceChildren();
    results.hidden = true;
    o.list.hidden = false;
  };
  const typed = () => {
    if (timer != null) clearTimeout(timer);
    timer = null;
    const q = input.value.trim();
    if (!q) return end();
    if ([...q].length >= TYPED_CHILDREN && (q !== sent || failedLast)) timer = setTimeout(() => begin(), WAIT);
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== "Escape" || ev.isComposing) return;
    ev.preventDefault();
    if (!input.value) return input.blur();
    input.value = "";
    end();
  };
  const begin = (clicked = false) => { sent = input.value.trim(); ask(true, null, clicked); };
  const toCount = () => count.focus({ preventScroll: true });
  /** A button goes on with what was asked, unless another text is waiting: then that one is asked. */
  const goOn = (from: string | null, anew = false) => {
    // the button goes; whoever moves the focus from here on keeps it
    toCount();
    if (timer != null) begin(true); else ask(anew, from, true);
  };

  /**
   * Asks from `from` on until something new is found, the listing ends or IN_A_ROW requests ran: a page
   * may be short or empty without being the last. `first`: the finds replace what is shown.
   */
  async function ask(first: boolean, from: string | null, clicked: boolean) {
    giveUp();
    const run = asked, ctl = abort = new AbortController();
    busy(true);
    failedLast = false;
    // a button left there would mix this search with the last one; whoever stands on it moves along
    const moved = clicked || (!!button && document.activeElement === button);
    if (moved) toCount();
    button = null;
    foot.replaceChildren();
    const fresh: Child[] = [], seen = new Set(first ? [] : listed);
    let marker = from, state: "end" | "more" | "stuck" = "end", failed: unknown = null;
    try {
      for (let i = 0; i < IN_A_ROW; i++) {
        const r = await o.api(childSearchPath(o.aspect, o.node, sent, marker), { signal: ctl.signal });
        const then = nextMarker(r.headers), page = (await r.json()) as Child[];
        if (run !== asked) return;
        for (const k of page) if (!k.file && o.shown(k) && !seen.has(k.node)) { seen.add(k.node); fresh.push(k); }
        state = !then ? "end" : then === marker ? "stuck" : "more";
        if (state === "more") marker = then;
        if (state !== "more" || fresh.length) break;
      }
    } catch (e) {
      if (run !== asked || ctl.signal.aborted) return;
      failed = e ?? new Error("failed");
    }
    busy(false);
    const s = failed ? describe(failed, "search") : null;
    if (s?.where === "none") { end(); return o.signedOut(); }
    if (first) { listed.clear(); count.replaceChildren(); found.replaceChildren(); }
    results.hidden = false;
    o.list.hidden = true;
    let target: HTMLElement | null = null;
    if (s) {
      failedLast = true;
      const e = failed as { status?: number; error_id?: string };
      // the node itself is gone or may no longer be read; a kernel without the route is something else
      const gone = e.status === 404 && e.error_id !== "request.unknown_path";
      const alert = el("div", { class: "wiki-alert", role: "alert", tabindex: "-1" }, gone ? t("wiki-not-found") : s.text ?? t(s.key), s.hint ? el("div", { class: "wiki-muted" }, s.hint) : null);
      const again = s.retry ? el("button", { type: "button", onclick: () => (lostMarker(failed) ? goOn(null, true) : goOn(marker)) }, t("wiki-search-again")) : null;
      foot.replaceChildren(alert, again ?? "");
      button = again;
      target = again ?? alert;
    } else {
      next = state === "more" ? marker : null;
      const items = fresh.map(o.item);
      for (const k of fresh) listed.add(k.node);
      found.append(...items);
      const line = foundLine(listed.size, state) as { key: string; args?: Record<string, unknown> };
      count.replaceChildren(t(line.key, line.args));
      const more = next ? el("button", { type: "button", onclick: () => goOn(next) }, t("wiki-find-more")) : null;
      button = more;
      foot.replaceChildren(more ?? "");
      target = items[0]?.querySelector("a") ?? more ?? count;
    }
    if (moved && document.activeElement === count) target?.focus();
  }

  return { element: el("div", {}, form, box), stop: () => { input.value = ""; end(); } };
}
