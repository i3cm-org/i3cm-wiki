# 0013 — The Markdown files of a node are rendered below its body

- Status: accepted
- Date: 2026-12-07
- Amends: [0001](0001-show-the-kernels-view-file.md) (a second source of text),
  [0003](0003-fixed-rules-for-rendering.md) (Markdown files are shown through the same rules),
  [0008](0008-bounded-link-resolution.md) (links are resolved in advance per rendered text),
  [0010](0010-bounded-lists-little-caching.md) (one more request per node)
- Amended by: [0020](0020-a-part-that-fails-leaves-the-rest.md) (what a failed file shows)

## Context

The idea of the page is: the object on top, the Markdown below. The body of the kernel's view file
holds the display name, the description and lists of references, but not the main text of an object.
Texts of an object are files in its folder, and that is where agents write them. A page that showed
only the view file would show little text, and readers would have to download each file to read it.

## Decision

1. Every file among the children of the node shown whose name in paths ends in `.md` (upper or lower
   case) is shown below the body, in the order of the list of children. This holds for every node
   with children, folders and the root included. Only children that were loaded count
   ([0010](0010-bounded-lists-little-caching.md)).
2. The first file stands open, under its name as a heading, and is loaded with the node. Further
   files stand folded below it and are fetched when first opened, then not again.
3. A file is fetched through the frame's `api` as text, never by navigation. The file name decides,
   not the media type of the answer: the text always goes through the same renderer and rules as the
   body ([0003](0003-fixed-rules-for-rendering.md)), or is shown as plain text when the frame
   exports no renderer ([0011](0011-first-increment-with-fallbacks.md)).
4. Relative links of such a file start at the node that holds it, because the file lies in that
   node's folder; links of the body start at the parent folder. Each file counts as a rendered text
   of its own for the links resolved in advance (at most 50 each).
5. A text of more than 1 MiB is not shown; "too large to show here" and a download stand in its
   place. The limit is provisional and is set after measuring.
6. A file that cannot be loaded shows "not loaded" with "Load again", which fetches only that file
   ([0020](0020-a-part-that-fails-leaves-the-rest.md)).
7. The files stay in the list of children as downloads.
8. If the kernel later puts the main text into the view file, this decision is checked against it.

## Alternatives considered

- **Show only the view file:** true to [0001](0001-show-the-kernels-view-file.md) in the narrowest
  sense, but the page would lack the text people come for.
- **All files open:** a node with many texts would load and render all of them at once.
- **Decide by the media type of the answer:** the answer's type is set by whoever wrote the file;
  safety must not depend on it.
- **A preview on request only:** one click more for the common case of one text per node.

## Consequences

A node with a text reads like a wiki page. The cost is one more request per opened node that has a
Markdown file. What is shown is still exactly what agents read, now from two sources: the view file
and the files next to it. Images in such files follow [0014](0014-images-as-alternative-text.md).
