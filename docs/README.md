# Documentation

The `wiki` module (namespace `wiki:`) lets people read the wiki that agents keep on i3cm objects.
Agents work on i3cm through a file system: every node of a view appears as a folder and as a
Markdown file `<name>.md`, whose front matter carries the object's identity, types, room, version
and attributes. The module shows exactly that file in the browser, for people, read-only, and
(planned for 0.12) lets them search the whole wiki in milliseconds by words in the text and by attribute values from the
front matter, through the kernel's full-text index.

The frame is the browser interface of the kernel (see the [browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md)).

In short: a page `main` with one component `<wiki-viewer>` fetches the Markdown view of a node from
the kernel (`GET /v1/aspects/{a}/index`), turns its front matter into a collapsible object view,
renders the body as Markdown through the frame's shared renderer, lists the node's children, offers a
table of contents, and follows wiki links and relative links to the next node. It reads through the
public API with the reader's own session, so a person sees exactly what they may read. Older versions
are shown as far as the kernel serves them. The module stores nothing and writes nothing.

| You want to | Read |
|---|---|
| Understand how the module is built and meets the kernel and the frame | [architecture.md](architecture.md), then [decisions/](decisions/README.md) for why |
| Know what the page shows, how links resolve, how it renders safely | [developer/ui.md](developer/ui.md) |
| Install or update the module on an instance | [operator/README.md](operator/README.md) |
| Make the page visible to people in a tenant | [tenant-admin/README.md](tenant-admin/README.md) |

The kernel's documentation explains the concepts these pages build on:
[architecture](https://github.com/i3cm-org/i3cm-base/blob/main/docs/architecture.md),
[type notation and views](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/types.md),
[module repos](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md),
[browser UI](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md) and the
[REST API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md).

## State

These pages describe module version 0.1.0. Things that depend on later kernel versions are marked
**later** where they occur; things that are not decided yet are listed under
[Open questions](#open-questions).

Not part of the first version: editing, static export, differences between versions, comments.
Search is planned for 0.12: the kernel builds the full-text index and the search endpoint; the wiki
page offers a search over the current view, and the frame's main view a search over everything.

## Requires

- **Kernel** 0.12 or later: module pages with a name and a level.
- **Browser frame** that provides, through `@i3cm/ui`: Markdown rendering with fixed sanitizer rules
  and wiki links, the front matter parser, the object view component, paging helpers, the version
  list with a selection event, `pageHref`, the error bar, and page addresses with parameters
  (`context` and `context-change`). See [architecture](architecture.md#what-the-frame-provides).

The building blocks are agreed with the maintainers of the frame and are being built. The exact
kernel and frame versions are given in the release notes of the module.

## Open questions

- **Pages for any view (proposed).** The page should receive its address parameters (`a`, `n`, `v`)
  from the frame for every view, not only for views of its own module. That needs a page flag
  (`anyAspect`) which the kernel does not offer yet; it has been requested, not accepted. Until then
  the page reads the parameters from the address itself.
- **File headers (approved, not yet released).** The kernel is to serve files with
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`. Until a kernel release
  contains this, the page's own rule (files never open as a page) is the only protection.
- **How the page becomes visible (proposed).** An empty room and a reader profile, or an explicit
  form in the kernel for pages without requirements; see
  [decision 0006](decisions/0006-visible-through-an-empty-room.md).
- **"Open in wiki" in the index tab (proposed).** Requested from the frame, not yet agreed.
- **Front matter already parsed (proposed).** The kernel could return the front matter as JSON next
  to the file; then no parser is left in the browser. Requested, not accepted.
- **A standard view per type (proposed).** The kernel is to describe, per type, how an object is
  shown in a list: icon, label, a short description and its most important views. The top line of
  the object view will then be built from it, one line per type that has one, with the description
  and links to those views when opened. Until then the top line shows name, types, room and version.
- **Links by name only.** Meant to be resolved by the kernel once it offers a resolver; how several
  matches are handled is not decided.

## Linking to the wiki

Other modules, the frame and outside texts (mails, discussions) link to the wiki with one of two
stable addresses:

| Form | Address | Stays valid |
|---|---|---|
| per object (preferred) | `<instance>/#p=wiki/main&a=_id&n=o:<uuid>` | as long as the object exists, also after renaming or moving |
| per place in a view | `<instance>/#p=wiki/main&a=<aspect>&n=<node>` | as long as the node exists |

Code builds the first form with `pageHref("wiki", "main", { a: "_id", n: "o:" + id })` from
`@i3cm/ui` instead of assembling it. If the module is not active in the tenant, the frame shows
"page not available". A readable path form (`&path=/…`) may be added later; the two forms above
stay valid.
