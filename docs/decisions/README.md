# Design decisions

Decisions that shape the `wiki` module, in the format of MADR (Markdown Architectural Decision
Records). Each record states its context, the decision, the alternatives considered and the
consequences. A record is never rewritten in substance: a later decision supersedes it and the old
record points to its successor. Decisions of the kernel that the module follows (rights from profiles,
the view language, module pages per level, colour schemes and others) are recorded in the kernel's
[decisions](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/README.md) and not repeated
here.

New records start from [the template](0000-template.md).

| Record | Decision | Status |
|---|---|---|
| [0001](0001-show-the-kernels-view-file.md) | The page shows the kernel's view file, the same one agents read; it does not rebuild the view | accepted |
| [0002](0002-render-in-the-browser.md) | Markdown is rendered in the browser with the frame's renderer and existing extensions, not by a wiki engine | accepted |
| [0003](0003-fixed-rules-for-rendering.md) | Rendering follows fixed sanitizer rules, and files never open as a page | accepted |
| [0004](0004-read-through-the-public-api.md) | The page reads through the public API with the reader's session and decides no rights | accepted |
| [0005](0005-a-page-of-its-own.md) | A page of its own in the module; the rendering is shared with the frame's index tab | accepted |
| [0006](0006-visible-through-an-empty-room.md) | The module becomes visible through an empty room and a reader profile | proposed |
| [0007](0007-versions-attributes-first.md) | Versions are built completely; the page detects what the kernel can serve | accepted |
| [0008](0008-bounded-link-resolution.md) | Links are resolved in a bounded way: the first 50 in advance, the rest when followed | accepted |
| [0009](0009-two-browser-settings.md) | The page remembers two settings in the browser, and nothing else | accepted |
| [0010](0010-bounded-lists-little-caching.md) | Lists are read in bounded batches, and the page caches almost nothing | accepted |
