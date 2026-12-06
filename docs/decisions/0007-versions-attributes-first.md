# 0007 — Older versions show their attributes now and their body once the kernel serves it

- Status: proposed
- Date: 2026-12-06

## Context

Every change to an object creates a version. The kernel already serves the attributes of an older
version and the list of versions, but not yet the view file at an older version. Waiting for that
would leave people without any history in the wiki.

## Decision

1. The version list comes from the kernel as it is, with account, time and kind; the module resolves
   no account names itself.
2. Choosing a version shows the attributes of that state in the object view.
3. The body stays current, and a band at the top says so, with a way back to the current version.
4. As soon as the kernel serves the view at a version, the body follows the chosen version and the
   band drops the remark.

## Alternatives considered

- **Show versions only when the body can follow:** no history at all until then.
- **Rebuild an old body from attributes:** a second rendering of the view, which 0001 rules out.

## Consequences

People see what changed in the attributes right away. Links from an older state lead to the current
target, which the band also says. Frozen states and states that arrive through git can join the same
list later.
