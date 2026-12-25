# 0025 — Navigation is the frame's tree, and the address leads

- Status: accepted
- Date: 2026-12-25
- Supersedes: [0024](0024-a-search-of-its-own-for-long-lists.md); points 2, 6 and 7 of
  [0012](0012-the-page-keeps-its-own-address.md)
- Amends: [0009](0009-two-browser-settings.md) (what counts as the last view),
  [0019](0019-only-objects-have-a-page.md) (the root, groups and folders name the tree instead of listing
  their children)

## Context

The page had a navigation of its own: a choice of views, breadcrumbs, the list of children and a search in
long lists. The frame now has a tree of all views for the pages of modules, `<base-aspect-tree>`. It writes
`a` and `n` into the address, selects the node again on Back and Forward and reports each selection with the
event `select`; the page is not built anew. Without `a` it shows the first view and writes that into the
address as soon as it enters the page. It does not remember a view.

## Decision

1. The page shows the frame's tree with all views and without a detail, and itself beside it. Its own
   navigation goes; files stay below the text, where they are downloaded.
2. The address leads. The page reads it at the start and on `select` and loads what differs from the node
   shown. Nothing is taken from the `context`, so there is one source and no order between two.
3. A step in the page writes the address first, marked in `history.state` as one of the tree's, and then tells
   the tree with `select(aspect, node)`, which neither writes nor reports. So no step is written twice and no
   event answers another.
4. The page puts the tree in itself, instead of naming it in its template. The view last used is known only
   after two requests (`GET /v1/me` for the key, `GET /v1/aspects` for the check); until then a tree in the
   template would have written its first view into the address, and nothing would tell that from a link to
   that view.
5. The page no longer reads the address ahead of the frame.
6. There is no replacement for a frame without the tree.

## Alternatives considered

- **The tree in the template, corrected afterwards:** the first view would flash up, and the page would have
  to catch the address before the tree sees it, with listeners ahead of the frame's.
- **Follow the `context`:** it does not say version, search or file, and is empty for another view.
- **Keep the own navigation for older frames:** two ways through the same page, both to be tested.

## Consequences

The module needs kernel 0.13.0, from the pre-release 0.13.0-beta.1 on. Each choice in the tree costs one more
request, as the frame reads the node before it reports it. The search in long lists is gone until the tree has
one; the search over everything stays. What the tree does not find is shown without being selected.
