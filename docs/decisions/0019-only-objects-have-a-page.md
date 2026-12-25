# 0019 — Only objects have a page; the root, groups and folders show their children

- Status: accepted
- Date: 2026-12-07
- Amends: [0001](0001-show-the-kernels-view-file.md)
- Amended by: [0025](0025-the-tree-of-the-frame.md) (the children stand in the tree)

## Context

[0001](0001-show-the-kernels-view-file.md) shows the kernel's view file for a node. Not every node
has one worth showing: for the root of a view, a group or a folder the kernel answers with nothing
but a generated heading. The route that describes a single node (`GET /v1/aspects/{a}/node`, see
the kernel's [REST API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md))
answers only for objects and groups and rejects the root and folders, so a page that started with it
could not open the root of a view at all.

## Decision

1. The page reads a node through `GET /v1/aspects/{a}/entry`, which answers for the root, groups,
   folders and objects alike.
2. It asks for the view file only when the entry is an object (it carries an id). The root, groups
   and folders show their heading, the Markdown files among their children
   ([0013](0013-markdown-files-below-the-body.md)) and their children.
3. The root of a view is its start page. If it has a child node named `_index`, that node's view
   file is rendered there, with the other children below. The rule holds only at the root; the
   kernel does not treat the name specially.
4. If the kernel answers 404 for the view file of an object whose entry was just there, the page
   shows the children alone.
5. A node with neither page nor children says so.

## Alternatives considered

- **Ask for the view file of every node:** folders would show a made-up heading as if it were
  content.
- **Describe nodes through `GET /v1/aspects/{a}/node`:** fails for the root and folders.
- **`_index` in every folder:** a convention the file system does not have; kept to the start of a
  view.

## Consequences

Every node of a view can be opened, the root included, and none shows an empty page. Folders cost
no request for a view file.
