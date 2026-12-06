# 0005 — A page of its own in the module; the rendering is shared with the frame's index tab

- Status: accepted
- Date: 2026-12-06

## Context

The frame already has an index tab that shows a node's Markdown view. A wiki needs more: a way in
without a link, a collapsible object view, children, breadcrumbs and versions. Building that into the
frame would make a module-neutral tab carry wiki behaviour; building it twice would let the two drift.

## Decision

1. The module has one page `main` on the level `work`, with one component `<wiki-viewer>`.
2. Rendering, front matter parsing, link resolution and the object view are building blocks of the
   frame (`@i3cm/ui`), used by both the page and the index tab.
3. The page has stable addresses that others link to: `#p=wiki/main&a=_id&n=o:<uuid>` per object
   (built with the frame's `pageHref`), and `#p=wiki/main&a=<aspect>&n=<node>` per place in a view.
4. *(Proposed, depends on the frame.)* The index tab offers "Open in wiki" with the first form when
   the page is in the reader's page list.
5. *(Proposed, needs a kernel change that is not accepted yet.)* The page is declared with
   `anyAspect`, so that the frame passes it nodes of any view. Until then the page reads the address
   itself.

## Alternatives considered

- **Extend the index tab:** the tab would stop being module-neutral, and there would be no address
  for a wiki on its own.
- **A copy of the rendering in the module:** two implementations of the same rules.

## Consequences

One rendering for the whole UI. Modules, the frame, mails and discussions can point to a wiki page
with an address that survives renaming. The module waits for the frame's building blocks; it ships
no copy of them.
