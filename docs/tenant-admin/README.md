# Tenant administration: the `wiki` module

This page covers setting up the `wiki` module in a tenant. Groups, profile assignments and rights in
general are described in the kernel's
[tenant administration guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/README.md) and
its page on [profiles and rights](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/profiles-and-rights.md).

## The module in a tenant

Activate the module in the tenant like any optional module. It brings the room `wiki` (always
empty) and the profile `wiki:reader`. It brings no types, no account and no data.

## Making the page visible

**Status: proposed, not yet confirmed on a running instance**
([decision 0006](../decisions/0006-visible-through-an-empty-room.md)). The steps below describe the
arrangement the module is built for: pages by level and a module that counts as visible through a
readable room, both planned for kernel 0.12. Until that is delivered and confirmed, the frame's own
rule decides who is offered the page; it is described under
[tool pages](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#tool-pages) in the kernel's browser UI guide (a page is offered when the
frame loaded the module's template: the module is active and has browser code, or has a view the
person sees). The kernel may later offer a simpler form (see
[open questions](../README.md#open-questions)).

As proposed: a module page is shown to people who can see the module. Because `wiki` has no objects
of its own, it counts as visible to someone only through its room:

| Profile | Grants | Give it to |
|---|---|---|
| `wiki:reader` | read on the empty room `wiki` | a group that holds everyone who should see the page, usually all people of the tenant |

Assign `wiki:reader` to that group once. The page "Wiki" is then to appear as a button in the
frame's header for those people. Add new people to that group when you create their accounts. To
check, sign in as a person of the group and look for the page "Wiki".

## What people see

The profile only makes the page appear. What a person sees in it is decided by the rights they
already hold: the page reads with the person's own session, and every object, room name and version
appears only if the person may read it. Objects a person may not read appear as "not found", never
as "forbidden"; the name of a room they may not read is not shown.

Nothing has to be configured for the wiki content itself. Whatever agents keep in the views a person
can read is readable in the page. That includes the Markdown files of a node, which the page shows
below the node's own text, and other files, which it offers as downloads. A dead link and a link to
something the person may not read look the same: struck through, with "(not found)".

When another person signs in in the same browser tab, the page drops everything it had read before
([decision 0016](../decisions/0016-caches-bound-to-the-sign-in.md)). The browser remembers only two
conveniences per tenant and account: whether the object view is open and the view last chosen
([decision 0009](../decisions/0009-two-browser-settings.md)).

## What people cannot do

The page is read-only. Changes to the wiki are made by agents (or people) through the file system or
the API, under their own rights. What the page shows and how it behaves is described in
[the wiki page](../developer/ui.md).
