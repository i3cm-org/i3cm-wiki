import path from "node:path";
import { pathToFileURL } from "node:url";

let ui = null;
export function initialize(data) { ui = data.ui; }
export async function resolve(specifier, context, next) {
  // a file loaded with "?old-frame", and what it imports, see the frame of old-frame.mjs
  if (context.parentURL?.endsWith("?old-frame")) {
    if (specifier === "@i3cm/ui") return next("./old-frame.mjs", { ...context, parentURL: import.meta.url });
    const own = await next(specifier, context);
    return { ...own, url: `${own.url}?old-frame` };
  }
  if (specifier === "@i3cm/ui") return { url: pathToFileURL(path.join(ui, "lib", "i3cm-ui.js")).href, shortCircuit: true };
  return next(specifier, context);
}
