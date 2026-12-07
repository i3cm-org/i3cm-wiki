# 0001 — The page shows the kernel's view file, the same one agents read

- Status: accepted
- Date: 2026-12-06
- Amended by: [0013](0013-markdown-files-below-the-body.md) (Markdown files of the node),
  [0018](0018-names-in-paths-from-the-kernel.md) (which name is sent),
  [0019](0019-only-objects-have-a-page.md) (which nodes have a view file),
  [0011](0011-first-increment-with-fallbacks.md) (the module parses the view file itself)

## Context

Agents keep a wiki on i3cm objects through the file system. For every node of a view the kernel
generates a Markdown file with front matter (identity, types, room, version, attributes) and a body
(title, description, sections with links). People should be able to look into the same wiki. If the
page built its own picture of an object, people and agents would see different things, and every
change to the view would have to be made twice.

## Decision

1. The page fetches the view file through `GET /v1/aspects/{a}/index`, which returns the same bytes
   the file system shows.
2. It always sends the node's file name, so names that collide resolve as in the file system.
3. The front matter becomes the object view, the body is rendered as Markdown; a "Source" button
   shows the file unchanged.

## Alternatives considered

- **Assemble the page from object, type and reference requests:** a second rendering of the same
  view, which would drift from what agents read.
- **A separate wiki store:** contradicts the idea that the objects are the wiki.

## Consequences

What agents read and what people read are the same by construction. Whatever the kernel adds to the
view (the main text of a wiki page, references in the front matter) appears without a change to the
module. The page depends on the view file's format, which the kernel owns.
