# 0007 — Versions are built completely; the page detects what the kernel can serve

- Status: accepted
- Date: 2026-12-06
- Amended by: [0011](0011-first-increment-with-fallbacks.md) (the version list with and without a
  selection mode)

## Context

Every change to an object creates a version. The kernel already serves the attributes of an older
version and the list of versions, but not yet the view file at an older version. Waiting for that
would leave people without any history in the wiki.

## Decision

1. The version list comes from the kernel as it is, with account, time and kind; the module resolves
   no account names itself.
2. Choosing a version asks for the view at that version and checks the `_version` it gets back.
3. If the kernel served that version, the whole older state is shown.
4. If the kernel returned the current state, the object view shows the attributes of the chosen
   version, the body stays current, and a band says so, with a way back to the current version.
5. When the kernel learns to serve older views, the full older state appears with no change to the
   module.

## Alternatives considered

- **Show versions only when the body can follow:** no history at all until then.
- **Wait for the kernel before building versions:** the feature would need a second build later.
- **Rebuild an old body from attributes:** a second rendering of the view, which 0001 rules out.

## Consequences

The selection mode of the version list is delivered by the frame; if it is missing, the page shows
the version list in its current form and cannot set a version itself.

People see what changed in the attributes right away. Links from an older state lead to the current
target, which the band also says. Frozen states and states that arrive through git can join the same
list later.

**State of delivery (added 2026-12-07).** The frame of kernel 0.12 delivers the selection mode
(`selectOnly`, event `version-open`). The kernel does not serve the view file at an older version
yet (it ignores `at`), so point 4 applies. The older state shown carries id, all types, room, the
file name of the content and the attributes of that version.
