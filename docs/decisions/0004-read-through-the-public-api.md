# 0004 — The page reads through the public API with the reader's session and decides no rights

- Status: proposed
- Date: 2026-12-06

## Context

The wiki is only useful if people see exactly what they may read, like agents in the file system. A
page that decided rights itself would become a second place where rights are kept.

## Decision

1. Every request goes through the frame's `api` with the reader's session.
2. The client checks no rights. What the server does not return does not exist for the page.
3. Objects the reader may not read appear as "not found", never as "forbidden". "Not visible"
   appears only where the server says so itself (hidden parts in the version list). The name of a
   room the reader may not read is not shown.
4. No cache across readers; the view is fetched each time a node is opened.

## Alternatives considered

- **A server-side operation of the module that renders pages:** it would run with its own identity
  and would have to repeat the caller's rights.

## Consequences

The page is consistent with the file system and the API by construction. Session rooms and profiles
take effect without any change to the module.
