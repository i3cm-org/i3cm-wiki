# 0006 — The module becomes visible through an empty room and a reader profile

- Status: proposed
- Date: 2026-12-06

## Context

A module page is offered to the people who can see the module. The [published rule of the kernel](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#tool-pages)
counts a module as visible when it has at least one view in the tenant; a rule that also counts
readable rooms is planned for kernel 0.12. Whether a read right on an empty module room is enough
has still to be shown on a running instance. The `wiki` module has no types, views or objects of its own,
so without help it would be visible to nobody. The kernel has no profile that every person holds
automatically.

## Decision

1. The module brings a room `wiki` that stays empty, and a profile `wiki:reader` with read on that
   room.
2. The tenant administrator assigns `wiki:reader` once to a group of everyone who should see the page.
3. If the kernel introduces an explicit form for pages that every signed-in person sees (for
   example a page without requirements), the room and the profile are dropped in favour of it, by a
   later record. Whether the kernel offers such a form is an open question with its maintainers.

The record becomes accepted when the arrangement is confirmed on a running instance.

## Alternatives considered

- **Requiring an existing profile:** there is none that every person holds.
- **Making the page part of another module:** ties the wiki to a business function it does not have.

## Consequences

One assignment per tenant. The room grants nothing beyond making the page appear; what people see in
it still depends on their rights on the objects.
