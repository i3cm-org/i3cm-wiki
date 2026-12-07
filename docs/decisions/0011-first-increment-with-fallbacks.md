# 0011 — The first increment runs on the frame as it is, with fallbacks of its own

- Status: accepted
- Date: 2026-12-07
- Amends: [0002](0002-render-in-the-browser.md), [0005](0005-a-page-of-its-own.md)

## Context

[0002](0002-render-in-the-browser.md) and [0005](0005-a-page-of-its-own.md) build the page from
building blocks of the frame: the Markdown renderer, an object view component, paging helpers, an
error bar, the page address passed to the page, and a version list that reports a selection. Most of
these are agreed but not delivered. A module may import only `@i3cm/ui` and its own files (the
kernel's module check rejects anything else), so it cannot reach into the frame for a part that is
there but not exported. Waiting for every delivery would leave people without any wiki page.

## Decision

1. The module is built against the frame as it is and never changes the frame. For each missing
   part it carries a small fallback of its own, and each fallback is replaced when the frame
   delivers the part.
2. **Body.** If `@i3cm/ui` exports `renderMarkdown`, the body is rendered by it. If not, the body is
   shown as plain text in a `<pre>`, and links in it cannot be followed. The page detects the export
   when it runs ([`wiki.ts`](../../i3cm/ui/wiki.ts)); rendered Markdown appears with no change to the
   module. The module never ships a Markdown library, a sanitizer or a copy of the frame's renderer.
3. **Address.** The page keeps its address itself; see
   [0012](0012-the-page-keeps-its-own-address.md).
4. **View file.** The module splits and parses the view file itself
   ([`frontmatter.ts`](../../i3cm/ui/frontmatter.ts)), until the kernel returns the front matter
   parsed or the frame offers a parser.
5. **Paging.** The page reads children in a loop of its own: 1,000 per request, going on after the
   last node, at most 5 requests, then "shortened". After a request that ends on a file it goes on
   by position, because all files of a node carry the node that holds them.
6. **Object view.** The page builds the object view itself, from a model without DOM
   ([`object-view-model.ts`](../../i3cm/ui/object-view-model.ts)): a toggle button and, next to it,
   the button "Versions". The model stays when the frame's component replaces the view.
7. **Error bar.** An element of the page itself with `role="alert"`, above the content.
8. **Versions.** The frame's version list is used in the form it has. The logic for a chosen version
   ([0007](0007-versions-attributes-first.md)) is built and tested and works for an address that
   carries a version; the selection in the list is wired once the list reports it.
9. Search, the standard view per type, the table of contents and heading anchors have no fallback:
   without the deliveries they need, they are not there.

## Alternatives considered

- **Wait for the frame:** no page at all for an unknown time, and nothing to test the logic against.
- **Copy the frame's renderer into the module, or ship a renderer:** a second place where Markdown
  is sanitized, which [0002](0002-render-in-the-browser.md) rules out.
- **Import the frame's files by relative path:** rejected by the kernel's module check, and it would
  tie the module to the frame's inner layout.

## Consequences

The page works today: object view, children, breadcrumbs, files, Markdown files of a node, and
versions by address. Until the renderer is exported, text is plain text, which is safe but bare.
The module carries code that will be removed again (paging, object view, error bar, reading the
address ahead of the frame); each piece is small and marked as a fallback. What is delivered and
what is not is listed under [Requires](../README.md#requires).
