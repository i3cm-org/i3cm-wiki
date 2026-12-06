# 0002 — Markdown is rendered in the browser with the frame's renderer, not by a wiki engine

- Status: proposed
- Date: 2026-12-06

## Context

The first idea was to embed an existing wiki engine that already turns front matter into HTML. A
whole engine (such as Wiki.js, MkDocs or Gollum) brings its own store, its own users and rights and
its own history. Its content would have to be mirrored from i3cm and kept in step, and every mirror
is a side entrance that must repeat the room rules. The kernel's front matter is `key: <JSON value>`
per line, not general YAML, so even an engine used only as a library would need a parser of its own.
The browser frame already ships a Markdown renderer and a sanitizer.

## Decision

1. Render in the browser with the renderer and sanitizer the frame ships, through `@i3cm/ui`.
2. Parse the front matter with a small parser in the frame (each line is JSON).
3. Ship no Markdown library and no sanitizer in the module.

## Alternatives considered

- **A whole wiki engine as its own service, with a mirror:** a second store, second rights and a
  second history next to the kernel; high effort to run; a foreign look without the colour schemes.
- **An engine only as a library (for example markdown-it with a front matter plugin):** a second
  library for the same purpose; the plugin expects YAML; it would have to be served by the frame.
- **Rendering on the server (comrak or pulldown-cmark):** the kernel would grow by HTML output and a
  sanitizer, and the HTML still has to go into the frame. Kept as an option for uses without a
  browser, such as export or search.

## Consequences

Little new code, one look with the rest of the UI, and one place where Markdown is sanitized. The
module depends on the frame's building blocks being available.
