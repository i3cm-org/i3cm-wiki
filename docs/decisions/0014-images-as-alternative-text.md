# 0014 — Images are shown as their alternative text for now

- Status: accepted
- Date: 2026-12-07
- Amends: [0003](0003-fixed-rules-for-rendering.md)

## Context

[0003](0003-fixed-rules-for-rendering.md) allows images only as `<img>` from the same origin. An
image in wiki text names a file of the node, which is reachable only through the API with the
reader's session. The frame's renderer turns `![x](picture.png)` into an `<img>` whose address
points at the frame's own origin; the browser would ask the frame for a file that is not there, and
would send that request for whatever path the text names.

## Decision

1. For now an image appears as its alternative text; without one, as the file name from its target.
2. Where the body is rendered, the page replaces every `img` in the renderer's result by that text
   before the result enters the page ([`wiki.ts`](../../i3cm/ui/wiki.ts)). This holds for the body
   and for the Markdown files of a node ([0013](0013-markdown-files-below-the-body.md)).
3. Planned: the page resolves the target through the list of children, fetches the bytes through the
   frame's `api`, and shows them from a temporary address of an allowed image type, released when
   the reader leaves the node. An image that cannot be resolved keeps its text. External images stay
   blocked by the frame's content security policy.

## Alternatives considered

- **Leave the `<img>` as rendered:** broken images and stray requests to the frame's origin.
- **Rewrite the address to the kernel's file route:** the route needs the reader's session through
  the frame's `api`, and it would let the browser load a file directly, which
  [0003](0003-fixed-rules-for-rendering.md) avoids.
- **Build image loading now:** more code and more surface before the plain page is proven.

## Consequences

Pages with images show text where the image would be; nothing is fetched for them. Whether the
browser starts a request for an `<img>` in the renderer's result before the page replaces it is
checked in the browser; if it does, the renderer must be able to leave images out, which is a
request to the frame.
