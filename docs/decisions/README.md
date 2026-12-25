# Design decisions

Decisions that shape the `wiki` module, in the format of [MADR](https://adr.github.io/madr/) (Markdown Architectural Decision
Records). Each record states its context, the decision, the alternatives considered and the
consequences. A record is never rewritten in substance: a later decision supersedes it and the old
record points to its successor. A later record that changes part of an earlier one says so in its head
("Amends" or "Supersedes") and is named in the earlier record's head ("Amended by"). Where a delivery
of the frame or the kernel changes what a record describes, a dated note "State of delivery" is added
at its end. Decisions of the kernel that the module follows (rights from profiles,
the view language, module pages per level, colour schemes and others) are recorded in the kernel's
[decisions](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/README.md) and not repeated
here.

New records start from [the template](0000-template.md).

| Record | Decision | Status | Notes |
|---|---|---|---|
| [0001](0001-show-the-kernels-view-file.md) | The page shows the kernel's view file, the same one agents read; it does not rebuild the view | accepted | |
| [0002](0002-render-in-the-browser.md) | Markdown is rendered in the browser with the frame's renderer and existing extensions, not by a wiki engine | accepted | |
| [0003](0003-fixed-rules-for-rendering.md) | Rendering follows fixed sanitizer rules, and files never open as a page | accepted | |
| [0004](0004-read-through-the-public-api.md) | The page reads through the public API with the reader's session and decides no rights | accepted | |
| [0005](0005-a-page-of-its-own.md) | A page of its own in the module; the rendering is shared with the frame's index tab | accepted | point 5 superseded by [0017](0017-no-page-flag-for-other-views.md) |
| [0006](0006-visible-through-an-empty-room.md) | The module becomes visible through an empty room and a reader profile | accepted | |
| [0007](0007-versions-attributes-first.md) | Versions are built completely; the page detects what the kernel can serve | accepted | |
| [0008](0008-bounded-link-resolution.md) | Links are resolved in a bounded way: the first 50 per rendered text in advance, the rest when followed | accepted | |
| [0009](0009-two-browser-settings.md) | The page remembers two settings in the browser, and nothing else | accepted | |
| [0010](0010-bounded-lists-little-caching.md) | Lists are read in bounded batches, and the page caches almost nothing | accepted | |
| [0011](0011-first-increment-with-fallbacks.md) | The first increment runs on the frame as it is, with fallbacks of its own: body as text where the renderer is missing, own object view, own error bar | accepted | body and version choice replaced at run time by the frame of kernel 0.12 |
| [0012](0012-the-page-keeps-its-own-address.md) | The page keeps its own address: steps with `history.pushState`, `/` and `:` unencoded | accepted | points 2, 6 and 7 superseded by [0025](0025-the-tree-of-the-frame.md) |
| [0013](0013-markdown-files-below-the-body.md) | The Markdown files of a node are rendered below its body: the first open, further ones folded, up to 1 MiB | accepted | |
| [0014](0014-images-as-alternative-text.md) | Images are shown as their alternative text for now | accepted | |
| [0015](0015-dead-links-lose-their-href.md) | A link that leads nowhere loses its href | accepted | |
| [0016](0016-caches-bound-to-the-sign-in.md) | What the page keeps in memory is bound to the sign-in | accepted | |
| [0017](0017-no-page-flag-for-other-views.md) | No page flag for views of other modules; the frame is to pass context for every readable view | accepted | |
| [0018](0018-names-in-paths-from-the-kernel.md) | Names in paths: the kernel's `pathName` is preferred when it is there | accepted | |
| [0019](0019-only-objects-have-a-page.md) | Only objects have a page; the root, groups and folders show their children | accepted | |
| [0020](0020-a-part-that-fails-leaves-the-rest.md) | A part that fails leaves the rest of the page | accepted | |
| [0021](0021-one-search-over-everything.md) | One search over everything, in place of the node | accepted | |
| [0022](0022-default-views-as-the-kernel-gives-them.md) | Default views are shown as the kernel gives them | accepted | |
| [0023](0023-icons-only-as-a-mask.md) | Icons of other modules only as a mask | accepted | |
| [0024](0024-a-search-of-its-own-for-long-lists.md) | A search of its own for long lists of children | superseded | by [0025](0025-the-tree-of-the-frame.md) |
| [0025](0025-the-tree-of-the-frame.md) | Navigation is the frame's tree, and the address leads | accepted | |
