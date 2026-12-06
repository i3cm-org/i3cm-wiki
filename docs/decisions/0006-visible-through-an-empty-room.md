# 0006 — The module becomes visible through an empty room and a reader profile

- Status: proposed
- Date: 2026-12-06

## Context

A module page without explicit requirements is shown to the people who can see the module, that is,
who can read one of its views or rooms. The `wiki` module has no types, views or objects of its own,
so without help it would be visible to nobody. The kernel has no profile that every person holds
automatically.

## Decision

1. The module brings a room `wiki` that stays empty, and a profile `wiki:reader` with read on that
   room.
2. The tenant administrator assigns `wiki:reader` once to a group of everyone who should see the page.
3. If the kernel introduces an explicit form for pages that every signed-in person sees, the room and
   the profile are dropped in favour of it, by a later record.

## Alternatives considered

- **Requiring an existing profile:** there is none that every person holds.
- **Making the page part of another module:** ties the wiki to a business function it does not have.

## Consequences

One assignment per tenant. The room grants nothing beyond making the page appear; what people see in
it still depends on their rights on the objects.
