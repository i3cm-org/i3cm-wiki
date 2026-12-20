# 0008 — Links are resolved in a bounded way: the first 50 per rendered text in advance, the rest when followed

- Status: accepted
- Date: 2026-12-06
- Amended by: [0015](0015-dead-links-lose-their-href.md) (how a dead link is shown),
  [0018](0018-names-in-paths-from-the-kernel.md) (which name is compared),
  [0013](0013-markdown-files-below-the-body.md) (the bound holds per rendered text)

## Context

The kernel has no call that turns a path into a node. A link in the body is resolved by walking the
path through the children of each folder. A page may hold hundreds of links, and a dead link should
not stay unnoticed until someone clicks it.

## Decision

1. Links are resolved in advance per rendered text (the body, and each Markdown file of the node,
   see [0013](0013-markdown-files-below-the-body.md)): at most the first 50 node links of a text are
   resolved when it is rendered, folder by folder, each folder requested once per opened node. The
   others look neutral and are resolved when followed.
2. A link that leads nowhere is shown struck through with the text "not found" (how exactly, and
   without an icon, is settled in [0015](0015-dead-links-lose-their-href.md));
   one found out on the click is changed in the same way. A target the reader may not read looks the
   same, because the server answers both alike.
3. A link by name only is not shown as dead but dotted, with the hint that it cannot be resolved
   yet.
4. A link to `/_id/<uuid>` is shown in the current view if the object is found there, otherwise in
   the view `_id`.

## Alternatives considered

- **Resolve all links in advance:** unbounded requests per page.
- **Resolve only on click:** dead links stay invisible until someone tries them.
- **A resolver in the kernel:** wanted for links by name; paths and `/_id/` work without it.

## Consequences

Pages with many links show some links neutral until they are followed. The limit of 50 can change
without changing any address.
