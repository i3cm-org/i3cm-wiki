# 0012 — The page keeps its own address: steps with `history.pushState`, `/` and `:` unencoded

- Status: accepted
- Date: 2026-12-07
- Amends: [0005](0005-a-page-of-its-own.md)
- Amended by: [0021](0021-one-search-over-everything.md) (the search in the address and in the history),
  [0025](0025-the-tree-of-the-frame.md) (points 2, 6 and 7 no longer hold)

## Context

A wiki page must be shareable by its address, and the browser's back button must lead to the node
shown before. [0005](0005-a-page-of-its-own.md) expected the frame to pass the address parameters
(`a`, `n`, `v`) to the page and to tell it about changes. The frame as it is rebuilds a page when
the
hash changes and, depending on its version, removes parameters it does not know. A page that changed
the address by assigning `location.hash` would be rebuilt on every step and could lose where it was.

## Decision

1. The page reads and writes its address itself, with pure functions in
   [`address.ts`](../../i3cm/ui/address.ts):
   `#p=<page>&a=<aspect>[&n=<node>][&v=<version>][&q=<query>]`. `<page>` is the key the frame shows
   the page under (`wiki/main` with named pages, `wiki` before).
2. **Reading.** The address comes from `location.hash`, read when the module file loads, on every
   `popstate`, on every `hashchange` (a listener on `window` in the capture phase, so it runs before
   the frame's) and when the component is built. An address read before the frame rebuilt the page
   wins: if the frame shortened the address meanwhile, the page writes the one it read back with
   `history.replaceState`.
3. **A step** to another node, view or version is one `history.pushState` with the new address,
   then loading. That gives one history entry and no `hashchange`, so the frame neither rebuilds the
   page nor removes parameters. A step to the address already shown writes no entry and does not
   load; "Load again" loads without writing.
4. Apart from point 2, `history.replaceState` writes only when the page started without a usable
   address and chose a view itself. An address that came from outside is left as it is.
5. **Written form.** Values are encoded as `encodeURIComponent` does, except that `/` and `:` stay
   as they are: `#p=wiki/main&a=_id&n=o:<uuid>`. Both forms are read; the decoded values count,
   so an address built with the frame's `pageHref`, which encodes `:`, leads to the same node.
6. A link to an address of the page, clicked while the page is open, changes the hash; the page sees
   it first and loads the node named.
7. The component listens for the frame's `context-change` from the start. Once the frame passes the
   address through and no longer rebuilds the page for a change within it, reading ahead of the
   frame is dropped; the functions that read and write the address stay.

## Alternatives considered

- **Assign `location.hash` for every step:** the frame rebuilds the page each time and may drop
  parameters.
- **Keep the place only in memory:** no shareable address, no back button.
- **Encode `/` and `:`:** valid, and read by the page, but addresses become hard to read.

## Consequences

Steps within the page are fast and lose nothing. The stable addresses of
[0005](0005-a-page-of-its-own.md) keep their meaning, in either spelling. The frame of kernel 0.12
leaves an address opened as a link or typed in as given and builds the page anew on every change of
the hash; with an older frame that rewrites the address before the module file is loaded, an address
opened from outside can still lose parameters. The page depends on running its `hashchange` listener
before the frame's. Reading ahead of the frame ends when the page uses the node context the frame passes since
kernel 0.12.7 ([0017](0017-no-page-flag-for-other-views.md)); version 0.1 does not use it yet.
