# 0009 — The page remembers two settings in the browser, and nothing else

- Status: accepted
- Date: 2026-12-06
- Amended by: [0025](0025-the-tree-of-the-frame.md) (the last view is the one last used in the tree)

## Context

The object view starts collapsed to its top line. A reader who prefers it open, or who works in one
view most of the time, should not have to choose again on every visit. The module has no place to
write to on the server, and wiki content must not be copied into the browser.

## Decision

1. The page keeps two values in the browser's local storage, separately per tenant and account
   (taken from `GET /v1/me`): whether the object view is open, and the last view chosen.
2. No names, titles or content are stored.
3. Every access to the storage is guarded; without storage the page works the same, only without
   memory. A value that does not fit is dropped.

## Alternatives considered

- **Store the settings with the account on the server:** a write path the module does not have.
- **Remember nothing:** the reader chooses again on every visit.

## Consequences

The settings belong to one browser; another browser starts with the defaults.
