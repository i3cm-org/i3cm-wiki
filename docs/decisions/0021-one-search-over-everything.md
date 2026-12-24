# 0021 — One search over everything, in place of the node

- Status: accepted
- Date: 2026-12-24
- Amends: [0012](0012-the-page-keeps-its-own-address.md) (when `replaceState` is used)

## Context

The kernel offers a full-text search over all objects the caller may read. It cannot be limited to a
view. People search while they type, share what they found, and expect Back to return to where they
were.

## Decision

1. The page has one search field, and it searches everything the reader may read, whatever
   view is shown.
2. The words go to the kernel as typed. Typing searches from three characters on, 150 ms after the
   last key; Enter searches at once.
3. The hits stand in place of the node. The node stays in the page, hidden, and is back when
   the search ends, without a request unless the page began with the search.
4. The address carries the search (`q`, and `all=1` for all types), with or without a view.
5. The first request of a search writes one entry to the history; every further change of the words,
   "all types" and the end of the search replace it.
6. While typing, default views are asked for as declared, so that no code of modules runs.
7. The page never searches types without a default view on its own; it offers it when nothing is found.

## Alternatives considered

- **A choice "only this view":** the endpoint knows no such limit; filtering hits in the page would
  give wrong counts and pages without hits.
- **Never write to the history while searching:** Back would leave the page instead of returning to
  the node.
- **An entry per request:** Back would walk through every word typed.
- **A list that opens over the page:** a second place for content, with its own focus and closing rules.

## Consequences

An object outside the view shown is found too and opens at its lasting address. Three characters and
150 ms are provisional.
