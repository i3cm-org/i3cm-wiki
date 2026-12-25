// The frame with a renderer that runs without a browser: it shows only the links [[target]] of a text.
// frame-resolve.mjs hands it to files loaded with "?link-frame".
import { el } from "@i3cm/ui";
export { I3cmElement, el, objectHref, renderDescription } from "@i3cm/ui";
export const renderMarkdown = (md) => el("div", {}, [...md.matchAll(/\[\[(.+?)\]\]/g)].map(([, to]) => el("a", { href: `#link:${encodeURIComponent(to)}` }, to)));
