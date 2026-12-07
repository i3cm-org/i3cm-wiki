# 0017 — No page flag for views of other modules; the frame passes context for every readable view

- Status: accepted
- Date: 2026-12-07
- Supersedes: point 5 of [0005](0005-a-page-of-its-own.md)

## Context

The wiki page shows nodes of any view, not only of views its own module brings (it brings none).
[0005](0005-a-page-of-its-own.md), point 5, proposed a page flag `anyAspect` in the kernel, so that
the frame would pass the page nodes of any view. The maintainers of the frame have since settled the
matter in the frame: a page is to receive its context for every view whose node the reader can read,
whichever module the view belongs to. A flag in the kernel is then not needed.

## Decision

1. The page is declared without `anyAspect`. The request for that flag is withdrawn.
2. The module relies on the frame's rule: context for every view whose node the reader can read.
   The rule is specified in the frame and **not yet delivered**.
3. Until it is delivered, the page reads `a`, `n` and `v` from the address itself
   ([0012](0012-the-page-keeps-its-own-address.md)).
4. After it is delivered, the address stays the source for the version and the query, and for the
   root and folders of a view as long as the frame reads a node ahead through a route that answers
   only for objects and files.

## Alternatives considered

- **A page flag in the kernel (`anyAspect`):** a kernel change and a second place that decides what
  a page may be shown, for something the frame can decide from what the reader can read.
- **Views of its own in the module:** the wiki would show only what it brought, not what agents
  keep.

## Consequences

One request less to the kernel and no flag to explain. With a frame that still checks views by
module, the frame may show a notice of its own above the page for views of other modules, and an
address opened from outside may lose parameters; both end with the frame's delivery. The module's
manifest ([`module.ts`](../../i3cm/module.ts)) needs no change for it.
