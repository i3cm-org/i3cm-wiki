import path from "node:path";
import { pathToFileURL } from "node:url";

let ui = null;
export function initialize(data) { ui = data.ui; }
export async function resolve(specifier, context, next) {
  // a file loaded with "?old-frame" or "?link-frame", and what it imports, see the frame of that file here
  const other = context.parentURL?.match(/\?(old-frame|link-frame)$/)?.[1];
  if (other) {
    if (specifier === "@i3cm/ui") return next(`./${other}.mjs`, { ...context, parentURL: import.meta.url });
    const own = await next(specifier, context);
    return { ...own, url: `${own.url}?${other}` };
  }
  if (specifier === "@i3cm/ui") return { url: pathToFileURL(path.join(ui, "lib", "i3cm-ui.js")).href, shortCircuit: true };
  return next(specifier, context);
}
