# Tenant administration: the `wiki` module

This page covers setting up the `wiki` module in a tenant. Groups, profile assignments and rights in
general are described in the kernel's
[tenant administration guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/README.md) and
its page on [profiles and rights](https://github.com/i3cm-org/i3cm-base/blob/main/docs/tenant-admin/profiles-and-rights.md).

## The module in a tenant

Activate the module in the tenant like any optional module. It brings the room `wiki` (always
empty) and the profile `wiki:reader`. It brings no types, no account and no data.

## Making the page visible

This arrangement is proposed and is confirmed on a running instance with each release; the kernel
may later offer a simpler form (see [open questions](../README.md#open-questions)).

A module page is shown to people who can see the module. Because `wiki` has no objects of its own,
it counts as visible to someone only through its room:

| Profile | Grants | Give it to |
|---|---|---|
| `wiki:reader` | read on the empty room `wiki` | a group that holds everyone who should see the page, usually all people of the tenant |

Assign `wiki:reader` to that group once. The page "Wiki" then appears as a button in the header
for those people. Add new people to that group when you create their accounts; until then they do
not see the page. To check, sign in as a person of the group and look for the "Wiki" button. If it does not appear, check the group assignment first.

## What people see

The profile only makes the page appear. What a person sees in it is decided by the rights they
already hold: the page reads with the person's own session, and every object, room name and version
appears only if the person may read it. Objects a person may not read appear as "not found", never
as "forbidden"; the name of a room they may not read is not shown.

Nothing has to be configured for the wiki content itself. Whatever agents keep in the views a person
can read is readable in the page.

## What people cannot do

The page is read-only. Changes to the wiki are made by agents (or people) through the file system or
the API, under their own rights.
