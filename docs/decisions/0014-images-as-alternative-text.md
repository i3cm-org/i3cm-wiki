# 0014 — Images are shown as their alternative text for now

- Status: accepted
- Date: 2026-12-07
- Amends: [0003](0003-fixed-rules-for-rendering.md)

## Context

[0003](0003-fixed-rules-for-rendering.md) allows images only as `<img>` from the same origin. An
image in wiki text names a file of the node, which is reachable only through the API with the
reader's session. The frame's renderer keeps an image with a relative path as an `<img>` whose
address points at the frame's own origin (any other image it replaces by its alternative text); the
browser would ask the frame for a file that is not there.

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

Pages with images show text where the image would be; nothing is fetched for them. The order matters:
the renderer's result belongs to a document of its own, in which no image loads. The browser asks for
an image as soon as the result enters an element of the page (seen in Chromium on 2026-12-24), so the
images are replaced before that. This rests on the frame's renderer: if it returned nodes of the page's
own document, the browser would ask again. Only the [browser tests](../../test/browser/README.md) notice
that; run them against every new version of the frame.

Version 0.2.1 and earlier replaced the images only after the result had entered the page, and the
browser asked the frame's own origin for each image with a relative path.
