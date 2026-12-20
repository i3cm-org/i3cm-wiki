# 0018 — Names in paths: the kernel's `pathName` is preferred when it is there

- Status: accepted
- Date: 2026-12-07
- Amends: [0001](0001-show-the-kernels-view-file.md), [0008](0008-bounded-link-resolution.md)

## Context

Links in wiki text name nodes by path, as the file system shows them. When two nodes of a folder
have the same name, the file system tells them apart with a suffix (for example `Plan ~2`). The
lists the API returns carry a `name` and, on collisions, a `fallbackName`, which is not always the
name the file system uses. The page would have to rebuild the file system's rule to follow such a
link, and would drift from it. The kernel has no call that resolves a name or a path.

## Decision

1. If an entry carries `pathName`, the kernel's name of the node in paths with collisions resolved
   as in the file system, that is its name in paths, and only that is compared
   ([`links.ts`](../../i3cm/ui/links.ts)).
2. Without `pathName`, a child matches by its `name` or its `fallbackName`.
3. The same order (`pathName`, else `fallbackName`, else `name`) holds wherever the page sends a
   name to the kernel: for a node's entry, its view file, the start page `_index`, Markdown files
   and downloads.
4. The page recognises the field when it runs; no change to the module is needed when the kernel
   starts to deliver it. Until then the fallback of point 2 applies, and links to colliding names
   may not resolve as in the file system.
5. Names are compared after NFC normalisation, case-sensitive, including spaces and suffixes.

## Alternatives considered

- **Rebuild the file system's collision rule in the browser:** a second implementation of a kernel
  rule.
- **A resolver call in the kernel:** not offered; still wanted for links by name only.
- **Wait for the field before resolving links at all:** no links until then, although most names do
  not collide.

## Consequences

Paths resolve as in the file system as soon as the kernel delivers the field, by construction.
Whether the `name` parameter the page sends with a node can then be dropped is checked against the
kernel when the field arrives.

**State of delivery (added 2026-12-20).** The kernel delivers the field since 0.12.2 (faster since
0.12.5): `children`, `entry` and the index (`_pathName` in the front matter) name the entry as the
file system shows it, collisions resolved. With such a kernel point 1 applies; the fallback of
point 2 remains for older kernels. Whether the `name` parameter can be dropped has not been checked
yet.
