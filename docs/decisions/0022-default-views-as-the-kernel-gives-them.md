# 0022 — Default views are shown as the kernel gives them

- Status: accepted
- Date: 2026-12-24
- Amends: [0020](0020-a-part-that-fails-leaves-the-rest.md) (a failure without a message)

## Context

A type can describe how its objects are shown: icon, name, description, fields and views. The kernel
puts this together per object. The top line of the object view was built from the front matter.

## Decision

1. The top line has one line per default view, in the kernel's order. Types without one stay as chips.
2. The page computes nothing from the attributes itself. Names and fields are plain text; descriptions
   go through the frame's renderer for descriptions.
3. The views a default view names are linked with the address the kernel gives. They lead into the
   application and stand under "Open in the application". Other addresses are left out.
4. The object view waits for the answer, so that the line does not change under the reader.
5. No default view, a failed request and an older version show the line with name and types, without a
   message. The mark "frozen" next to them is left out in the same way.

## Alternatives considered

- **"Not loaded" with "Load again" when the request fails:** the line with name and types shows the
  same object, and a button has no place inside the toggle.
- **Rewriting the links to wiki pages:** the views belong to the application; a rebuilt address would
  break when the kernel changes its own.

## Consequences

An object looks the same in the wiki as elsewhere. A module that is slow to contribute to a default
view delays the object view, not the search.
