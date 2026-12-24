# 0020 — A part that fails leaves the rest of the page

- Status: accepted
- Date: 2026-12-07
- Amends: [0010](0010-bounded-lists-little-caching.md),
  [0013](0013-markdown-files-below-the-body.md) (what a failed list or file shows)
- Amended by: [0022](0022-default-views-as-the-kernel-gives-them.md) (default views fail without a
  message)

## Context

A node is put together from several requests: its entry, its view file, breadcrumbs, the name of
its room, type descriptions, its children and its Markdown files. If any failure emptied the page,
a slow or failing side request would hide content that was read successfully.

## Decision

1. The entry and the view file decide whether the node can be shown. If one of them fails, the page
   shows the error ([`errors.ts`](../../i3cm/ui/errors.ts)): "Not found." in the page for 403 and
   404, the error bar with "Load again" otherwise.
2. If the breadcrumbs, the children or a Markdown file fail, the page shows everything else and, in
   the place of the missing part, "not loaded" with a button "Load again". For a Markdown file the
   button fetches only that file.
3. A room the reader may not read (an empty name, or an answer 403 or 404) shows the first 8
   characters of its id, with no further hint. If the request for the room's name fails for any
   other reason, "not loaded" stands in its place. If a type description cannot be read, the
   attributes appear alphabetically.
4. A failed download leaves the page as it is and reports in the error bar.
5. An answer that arrives after the reader has moved on is dropped.

## Alternatives considered

- **Any failure shows the error bar and nothing else:** simple, but hides what was read.
- **Leave the failed part out silently:** the reader cannot tell a node without children from
  children that did not load.

## Consequences

The page degrades part by part and always says what is missing. A failed part is not retried by
itself; the reader asks for it.
