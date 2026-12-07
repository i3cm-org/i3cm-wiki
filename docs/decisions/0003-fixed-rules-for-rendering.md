# 0003 — Rendering follows fixed sanitizer rules, and files never open as a page

- Status: accepted
- Date: 2026-12-06
- Amended by: [0014](0014-images-as-alternative-text.md) (images are text for now); previews of text files are planned, Markdown files follow [0013](0013-markdown-files-below-the-body.md)

## Context

Wiki text is written by agents and by people who write to the wiki. It is read by people who often hold more
rights, in their own origin, where scripts run with their session. Rendered Markdown is therefore a
path for stored script injection between levels of rights. The sanitizer's defaults allow more than a
wiki needs, and a link to an HTML or SVG file of the node would open that file in the reader's origin.

## Decision

1. A fixed sanitizer configuration, part of the frame's markdown functions: text markup, headings,
   lists, tables, code, quotes, links and images only; no `style`, no foreign `class`, no forms,
   frames, embedded objects, SVG or MathML; raw HTML in Markdown is shown as text.
2. Allowed URL schemes: `https:`, `mailto:`, `#` and relative paths.
3. External links open in a new tab with `rel="noopener noreferrer"`.
4. Files are fetched by script and offered as downloads; previews only for text and Markdown, images
   only as `<img>` from the same origin. A file is never opened as a page.
5. The kernel is to serve files with `X-Content-Type-Options: nosniff` and
   `Content-Security-Policy: sandbox` as a second line of defence (approved for the kernel, not yet
   released).
6. A corpus of known injections is part of the tests and must not run code.

## Alternatives considered

- **The browser's own Sanitizer API:** not yet available in all browsers.
- **The sanitizer's defaults:** they keep `style` and leave more surface than needed.
- **Opening files as links:** simple, but an HTML or SVG file would run in the reader's origin.

## Consequences

Some Markdown that uses raw HTML shows as text. Files take one click more (download instead of
navigation). The rules live in one place and protect the frame's index tab as well.
