# 0015 — A link that leads nowhere loses its href

- Status: accepted
- Date: 2026-12-07
- Amends: [0008](0008-bounded-link-resolution.md)

## Context

[0008](0008-bounded-link-resolution.md) shows a link that cannot be resolved struck through with
"not found". An `<a>` that keeps its `href` can still be clicked and focused, whatever
`aria-disabled` says, and a hint in a tooltip alone does not reach keyboard and screen reader users.
A click on such a link would change the hash to something the frame does not know, and the frame
would leave the page.

## Decision

1. A node link that cannot be resolved is no link any more: the page removes its `href`, keeps the
   target in `data-link`, strikes the text through and appends the visible text "(not found)". There
   is no warning icon;
   the words carry the meaning.
2. Without `href` it does nothing on a click and is not in the tab order.
3. A link that turns out dead on the click is changed the same way, and the error bar says "Target
   not found."
4. Not found and not readable look the same, because the server answers both alike
   ([0004](0004-read-through-the-public-api.md)).
5. A link by name only is not dead: it stays dotted, with a hint
   ([0008](0008-bounded-link-resolution.md)).
6. A link that resolves to a node gets the address of the node as its `href`
   ([0012](0012-the-page-keeps-its-own-address.md)), so a new tab, the middle button and copying the
   address reach the node.

## Alternatives considered

- **`aria-disabled` on a link with `href`:** prevents neither click nor focus.
- **A tooltip only:** invisible without a mouse.
- **Remove the element and leave bare text:** the reader no longer sees that the author meant a
  link, and the target is lost for inspection.

## Consequences

Dead links are visible, say so in words and cannot mislead a click. A link that was dead when the
page was rendered stays dead until the node is loaded again, even if the target appears meanwhile.
