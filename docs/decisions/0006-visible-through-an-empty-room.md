# 0006 — The module becomes visible through an empty room and a reader profile

- Status: accepted
- Date: 2026-12-06

## Context

A module page is offered to the people who can see the module. The [published rule of the
kernel](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#tool-pages)
counts a module as visible when it has at least one view in the tenant. The `wiki` module has no
types, views or objects of its own, so without help it would be visible to nobody. The kernel has no
profile that every person holds automatically.

*(Note of 2026-12-08: when this record was written, a rule that also counts readable rooms was
expected of the kernel. Kernel 0.12.1 delivers it for pages
without a requirement, and in addition a requirement a module declares per page
([rules for pages](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md#pages));
the decision below uses the requirement.)*

## Decision

1. The module brings a room `wiki` that stays empty, and a profile `wiki:reader` with read on that
   room. The module declares its page with that profile as its requirement
   (`requires: { profiles: ["reader"] }`).
2. The tenant administrator assigns `wiki:reader` once to a group of everyone who should see the
   page.
3. The room and the profile stay. *(Reworded 2026-12-08. The point first said they would be dropped
   if the kernel introduced a form for pages that every signed-in person sees, for example a page
   without requirements. That is answered: the kernel offers `requires`, and a page without it is
   listed for whoever sees the module, not for every signed-in person.)*

The record becomes accepted when the arrangement is confirmed on a running instance.

## Alternatives considered

- **Requiring an existing profile:** there is none that every person holds.
- **Making the page part of another module:** ties the wiki to a business function it does not have.
- **Requiring the right instead of the profile (added 2026-12-08):** the page could be declared with
  `requires: { may: { art: "read", type: "base:Room", room: "wiki" } }`, which lists it for everyone
  who may read the room `wiki`, by whatever profile. Narrower in what it names, but it ties the page
  to a right on a room that holds nothing; the profile says what is meant and is what the tenant
  administrator assigns.

## Consequences

One assignment per tenant. The room grants nothing beyond making the page appear; what people see in
it still depends on their rights on the objects.

**State of delivery (added 2026-12-07, replaced by the paragraph of 2026-12-08 below).** This
record stays proposed.

- **Today** the frame offers the page button to every person of a tenant once the module is active
  there and has browser code ([tool
  pages](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#tool-pages)). Nothing
  is checked on the room
  `wiki`, and the profile `wiki:reader` has no effect on who is offered the page. The data stays
  protected, because the server checks every request with the reader's rights
  ([0004](0004-read-through-the-public-api.md)).
- **Planned, with an upcoming step of the kernel:** the module declares its page in the manifest
  (`pages`) with `requires: { profiles: ["wiki:reader"] }`, and the kernel's list of pages
  (`GET /v1/ui/pages`) names the page only for people who hold that profile, in any room. The
  assignment of point 2 then takes effect. Whether the empty room of point 1 is still needed then,
  beyond giving the profile something to grant, is decided with that step.

**State of delivery (added 2026-12-08; the points on the frame and on tenant administrators and
guardians are replaced by the paragraph of 2026-12-20 below).** This record stays proposed until the arrangement is
confirmed on a running instance.

- **Delivered in the module:** the manifest declares the page `main` on the level `work` with
  `requires: { profiles: ["reader"] }` ([`module.ts`](../../i3cm/module.ts)).
- **Delivered in kernel 0.12.1:** the kernel reads the
  pages a module declares ([rules](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md#pages)), and
  `GET /v1/ui/pages` lists only the pages the caller may see
  ([API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#pages-of-the-user-interface)).
  The page is listed for a person who holds `wiki:reader`, directly or through a profile that
  includes it, in any room. This is visibility, not a right.
- **Not yet in the frame:** the frame uses that list only once its own change for page routes is on
  the kernel's main line. Until then it still offers the page to every person of a tenant where the
  module is active and has browser code, and the assignment of point 2 has no visible effect in the
  browser.
- **The empty room stays.** The kernel counts only profiles the caller actually holds, and none that
  grants nothing. The read right on the room `wiki` is what `wiki:reader` grants; without the room
  the profile would be empty and would not count. The question left open on 2026-12-07 is settled
  with this.
- **Tenant administrators and guardians are no exception.** As the kernel stands, they are listed
  the page only if they hold `wiki:reader` themselves. That is settled; open is only whether the
  kernel will change it.

**State of delivery (added 2026-12-20).** Kernel 0.12.1 to 0.12.8 are released.

- **The frame uses the list.** Since kernel 0.12.7 the frame reads `GET /v1/ui/pages` at its start
  and places the pages: `work` pages as buttons in its header, with the address
  `#p=<module>/<name>`. The page is offered only to the people the kernel lists it for, and the
  assignment of point 2 takes effect in the browser.
- **Guardians and tenant administrators see the page without the profile.** Since kernel 0.12.7 a
  page whose `requires` names `profiles` is listed for them also when they hold none of the
  profiles. Drones and agents a person invited still need `wiki:reader`. The question left open on
  2026-12-08 is settled with this.

**Confirmed (2026-12-25).** On a running instance of kernel 0.12.10 the page is offered to a person with
`wiki:reader` and to an administrator (`base:admin`, guardian and tenant administrator in one) without
it, and not to a person without it; `GET /v1/ui/pages` lists it for a drone with `wiki:reader` and not
for one without. The [browser tests](../../test/browser/viewer.test.mjs) check this. Not tried: a tenant
administrator who is no guardian, and agents a person invited. This record is accepted.
