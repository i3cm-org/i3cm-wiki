# 0003 — Rendering follows fixed sanitizer rules, and files never open as a page

- Status: accepted
- Date: 2026-12-06
- Amended by: [0011](0011-first-increment-with-fallbacks.md) (text stays plain text where the
  frame's renderer is missing or throws), [0014](0014-images-as-alternative-text.md) (images are
  text for now); [0013](0013-markdown-files-below-the-body.md) (Markdown files of a node are shown
  through the same rules); previews of text files are planned

## Context

Wiki text is written by agents and by people who write to the wiki. It is read by people who often
hold more
rights, in their own origin, where scripts run with their session. Rendered Markdown is therefore a
path for stored script injection between levels of rights. The sanitizer's defaults allow more than
a
wiki needs, and a link to an HTML or SVG file of the node would open that file in the reader's
origin.

## Decision

1. A fixed sanitizer configuration, part of the frame's markdown functions: text markup, headings,
   lists, tables, code, quotes, links and images only; no `style`, no foreign `class`, no forms,
   frames, embedded objects, SVG or MathML; raw HTML in Markdown is shown as text.
2. Allowed URL schemes: `https:`, `mailto:`, `#` and relative paths.
3. External links open in a new tab with `rel="noopener noreferrer"`.
4. Files are fetched by script and offered as downloads; previews only for text and Markdown, images
   only as `<img>` from the same origin. A file is never opened as a page.
5. The kernel is to serve files with `X-Content-Type-Options: nosniff` and
   `Content-Security-Policy: sandbox` as a second line of defence (see the state of delivery
   below).
6. A corpus of known injections is part of the tests and must not run code.

## Alternatives considered

- **The browser's own Sanitizer API:** not yet available in all browsers.
- **The sanitizer's defaults:** they keep `style` and leave more surface than needed.
- **Opening files as links:** simple, but an HTML or SVG file would run in the reader's origin.

## Consequences

Some Markdown that uses raw HTML shows as text. Files take one click more (download instead of
navigation). The rules live in one place and protect the frame's index tab as well.

**State of delivery (added 2026-12-07).** Points 1 to 3 are rules for the frame's renderer. The
frame of kernel 0.12 delivers a fixed configuration that works with a profile and a list of
forbidden parts, not with the list of allowed elements named here; it is described under
[layout](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#layout) in the
kernel's browser UI guide. Plain `#` fragments (point 2) are
shown as text by that renderer; only its own `#link:` targets reach the page. Point 5 is
delivered on the kernel's main line, in the unreleased 0.12
([kernel decision
0020](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/0020-stored-content-is-never-run-as-a-page.md),
[changelog](https://github.com/i3cm-org/i3cm-base/blob/main/CHANGELOG.md)). Point 6: such a corpus
is part of the frame's tests; the module has no
browser test of its own for it yet. Point 4 holds in the module with every frame.
