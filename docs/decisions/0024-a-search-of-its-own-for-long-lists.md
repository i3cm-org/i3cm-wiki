# 0024 — A search of its own for long lists

- Status: superseded by [0025](0025-the-tree-of-the-frame.md)
- Date: 2026-12-24

## Context

The page reads at most 5,000 children of a node and shows them as one list. In a long list the reader
has to scroll, and what lies beyond the limit cannot be reached at all. The [search over
everything](0021-one-search-over-everything.md) finds such an object, but among all others. From 0.13 on
the kernel can cut the children of a node down to those its full-text search finds.

## Decision

1. Long and shortened lists of children that hold an object have a search field of their own. Short
   ones have none.
2. The kernel searches; the page does not filter what it has loaded.
3. The finds stand in place of the list. The search is not part of the address.
4. The page follows the kernel's marker by itself until it has something to show, but only a bounded
   number of requests; then the reader decides.
5. What the search cannot find (folders, groups, files) is said next to the finds.

## Alternatives considered

- **Filter the loaded list in the browser:** quick, and finds folders and files too, but what the
  shortened list leaves out stays out of reach, and "nothing found" would be wrong.
- **One field for both searches, with a choice:** the two find different things and stand in different
  places of the page.
- **Search down the whole tree:** the kernel offers only the children of one node.

## Consequences

The page needs kernel 0.13. An older kernel ignores the words and answers with the whole list. When the
frame's tree takes over the list of children, this field goes with it.
