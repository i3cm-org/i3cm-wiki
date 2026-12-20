# 0016 — What the page keeps in memory is bound to the sign-in

- Status: accepted
- Date: 2026-12-07
- Amends: [0010](0010-bounded-lists-little-caching.md)

## Context

[0010](0010-bounded-lists-little-caching.md) keeps type descriptions in memory because they hold no
object data. They are, however, filtered by the modules active in the tenant, so they are not the
same for every sign-in. The page also keeps the list of views, the keys for the browser settings and
the names of listed nodes. A person can sign out and another sign in within the same tab; nothing
read with one sign-in may show through to the next.

## Decision

1. The page keeps only: the list of views, type descriptions per type name, the keys for the
   browser settings (from `GET /v1/me`), the names in paths of nodes met in lists of children, and
   the children of folders walked to resolve links.
2. All of it hangs on the component instance and on the sign-in. When the frame hands the component
   another `api`, everything is dropped before anything is shown; the same happens after a request
   answers 401 ([`wiki.ts`](../../i3cm/ui/wiki.ts)).
3. The children of folders are kept only while the page shows the same node.
4. There is no store at module level that would survive signing out and in within one tab.
5. The view file is still fetched each time a node is opened.

## Alternatives considered

- **Keep type descriptions for the life of the tab:** fewer requests, but one person's set of types
  could reach another.
- **Keep nothing:** one request per type for every node opened.
- **Key the caches by account:** more bookkeeping for the same effect as dropping them.

## Consequences

After a change of sign-in the first node costs the requests again. A test checks that type
descriptions are fetched again after another sign-in
([`component.test.mjs`](../../test/ui/component.test.mjs)).
