# 0010 — Lists are read in bounded batches, and the page caches almost nothing

- Status: accepted
- Date: 2026-12-06
- Amended by: [0016](0016-caches-bound-to-the-sign-in.md) (what is kept, and for how long),
  [0013](0013-markdown-files-below-the-body.md), [0020](0020-a-part-that-fails-leaves-the-rest.md)

## Context

Folders in a view can hold thousands of children, and objects can have many versions. The page
should stay quick and show current data, and nothing read with one person's rights may reach
another.

## Decision

1. Children are read 1,000 at a time, in at most 5 requests. If there are more, the list says
   "shortened, further entries not shown".
2. The version list is shown as long as the server returns it (at most 1,000 at a time) and says
   when further versions exist.
3. The view file is fetched every time a node is opened. Type descriptions, which hold no object
   data, are kept in memory while the page is open and dropped when the reader signs out. Folder
   contents walked to resolve links are kept only while the page shows the same node.

## Alternatives considered

- **Load without a limit:** a very large folder would block the page.
- **Load more while scrolling:** more code in the module for a rare case.
- **Cache views across pages:** stale content and a risk of showing one person's data to another.

## Consequences

Above 5,000 children part of the list is missing, and the page says so. Every step costs one request
for the view file.

*(Note of 2026-12-25: from kernel 0.13.0 on the page follows the marker `I3cm-Next`. The 5,000 then
count what the kernel read, entries the reader may not read included, so a shortened list can show
fewer.)*
