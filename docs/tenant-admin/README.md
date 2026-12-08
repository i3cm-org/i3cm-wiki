# Tenant administration: the `wiki` module

This page covers setting up the `wiki` module in a tenant. Groups, profile assignments and rights in
general are described in the kernel's
[tenant administration
guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/README.md) and
its page on [profiles and
rights](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/profiles-and-rights.md).

## The module in a tenant

Activate the module in the tenant like any optional module. It brings the room `wiki` (always
empty) and the profile `wiki:reader`. It brings no types, no account and no data.

## Who sees the page

**Today, in the browser: everyone in the tenant.** Once the module is active in a tenant, the frame
offers the page "Wiki" as a button in its header to every person of that tenant
([tool pages](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#tool-pages) in
the kernel's browser UI guide). The frame does not look at the profile `wiki:reader` for this yet;
assigning or withholding the profile changes nothing in the browser so far. If the page must not be
offered to everyone, do not activate the module in that tenant.

This does not open any data: the page reads with the person's own session, and the server checks
every request (see [What people see](#what-people-see)). A person without rights on any view sees
the page with nothing in it.

**Once the frame uses the kernel's list: people who hold `wiki:reader`**
([decision 0006](../decisions/0006-visible-through-an-empty-room.md), status proposed). The module
declares its page with the profile it requires, and the kernel (0.12.1, unreleased; on its main
line) lists the page only for people who hold `wiki:reader`, directly or through a profile that includes it, in any room
([pages of the user
interface](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#pages-of-the-user-interface)).
The frame is to take its pages from that list; that change is not on the kernel's main line yet. To
be ready for it:

| Profile | Grants | Give it to |
|---|---|---|
| `wiki:reader` | read on the empty room `wiki` | a group that holds everyone who should see the page, usually all people of the tenant |

Assign `wiki:reader` to that group once, and add new people to the group when you create their
accounts. Until the frame uses the list this has no visible effect; afterwards people outside the
group will no longer be offered the page.

Tenant administrators and guardians are no exception, as the kernel stands: they will be offered the
page only if they hold `wiki:reader` themselves. Put your own account into the group.

The profile is visibility, not a right: it decides who is offered the page and opens no data.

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
