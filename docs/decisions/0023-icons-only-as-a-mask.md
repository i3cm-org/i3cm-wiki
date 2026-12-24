# 0023 — Icons of other modules only as a mask

- Status: accepted
- Date: 2026-12-24

## Context

The icon of a default view is an SVG file of another module. An SVG file can carry scripts, links and
colours of its own.

## Decision

1. An icon is the CSS mask of an empty element, filled with the colour of the text. The page never
   fetches the file by script and never puts it into the document as content.
2. Only an address of the form `/v1/ui/modules/<module>/icons/<file>.svg` is used, without `%` and
   without further `/`. Anything else counts as no icon.
3. Without an icon the space stays empty. The type stands next to it as text.

## Alternatives considered

- **`img`:** runs no scripts, but keeps the file's colours, unreadable on a dark background.
- **The SVG in the document:** needs a sanitizer for SVG in the module.

## Consequences

Icons have one colour and follow light and dark. The kernel checks the files as well; the page does
not rely on it.
