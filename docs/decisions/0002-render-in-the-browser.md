# 0002 — Markdown is rendered in the browser with the frame's renderer, not by a wiki engine

- Status: accepted
- Date: 2026-12-06
- Amended by: [0011](0011-first-increment-with-fallbacks.md) (what the page does until the frame
  exports its renderer)

## Context

The first idea was to embed an existing wiki engine that already turns front matter into HTML. A
whole engine (such as [Wiki.js](https://js.wiki/), [MkDocs](https://www.mkdocs.org/) or
[Gollum](https://github.com/gollum/gollum)) brings its own store, its own users and rights and
its own history. Its content would have to be mirrored from i3cm and kept in step, and every mirror
is a side entrance that must repeat the room rules. The kernel's front matter is `key: <JSON value>`
per line, not general YAML, so even an engine used only as a library would need a parser of its own.
The browser frame already ships a Markdown renderer and a sanitizer.

## Decision

1. Render in the browser with the renderer and sanitizer the frame ships, through `@i3cm/ui`:
   [marked](https://github.com/markedjs/marked) and
   [DOMPurify](https://github.com/cure53/DOMPurify).
2. Prefer existing, maintained parts over own code, because own code has to be maintained:
   - heading anchors and the table of contents:
     [marked-gfm-heading-id](https://github.com/markedjs/marked-gfm-heading-id) (from the marked
     project);
   - wiki links: a small marked extension of our own, because the existing marked extension for wiki
     links is very young (0.0.x) and the mature plugins belong to other renderers
     ([markdown-it](https://github.com/markdown-it/markdown-it),
     micromark);
   - front matter: one `JSON.parse` per line for now; the goal, to be requested of the kernel, is
     that it
     returns the front matter already parsed, so that no parser is left in the client.
3. Ship no Markdown library and no sanitizer in the module.

## Alternatives considered

- **A whole wiki engine as its own service, with a mirror:** a second store, second rights and a
  second history next to the kernel; high effort to run; a foreign look without the colour schemes.
- **An engine only as a library (for example markdown-it with a front matter plugin):** a second
  library for the same purpose; the plugin expects YAML; it would have to be served by the frame.
- **[unified](https://unifiedjs.com/) with remark and rehype (remark-frontmatter, remark-wiki-link,
  rehype-slug,
  rehype-sanitize):** the most complete set, but dozens of small modules that need a bundler, which
  the frame does not use, and a larger supply chain.
- **[zero-md](https://github.com/zerodevx/zero-md) or [Toast UI
  Viewer](https://github.com/nhn/tui.editor):** a ready viewer component, but zero-md loads its
  parts from a CDN,
  which the frame's [content security
  policy](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
  forbids, and Toast UI brings an editor stack a viewer does not need.
- **A YAML parser ([js-yaml](https://github.com/nodeca/js-yaml),
  [gray-matter](https://github.com/jonschlinkert/gray-matter)):** accepts more than the kernel
  writes, and is one more
  dependency.
- **Rendering on the server ([comrak](https://github.com/kivikakk/comrak) or
  [pulldown-cmark](https://github.com/pulldown-cmark/pulldown-cmark)):** the kernel would grow by
  HTML output and a
  sanitizer, and the HTML still has to go into the frame. Kept as an option for uses without a
  browser, such as export or search.

## Consequences

Little new code, one look with the rest of the UI, and one place where Markdown is sanitized. The
module depends on the frame's building blocks being available.
