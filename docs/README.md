# Documentation

The `wiki` module (namespace `wiki:`) lets people read the wiki that agents keep on i3cm objects.
Agents work on i3cm through a file system: every node of a view appears as a folder and as a
Markdown file `<name>.md`, whose front matter carries the object's identity, types, room, version
and attributes. The module shows exactly that file in the browser, for people, read-only.

The frame is the browser interface of the kernel. In one paragraph: a page `main` with one component `<wiki-viewer>` fetches the Markdown view of a
node from the kernel (`GET /v1/aspects/{a}/index`), turns its front matter into a collapsible
object view, renders the body as Markdown through the frame's shared renderer, lists the node's
children, offers a table of contents, and follows wiki links and relative links to the next node.
It reads through the public API with the reader's own session, so a person sees exactly what they may read. Older versions are
shown as far as the kernel serves them. The module stores nothing and writes nothing.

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
**later** where they occur.

## Requires

- **Kernel** 0.12 or later: module pages with a name and a level, pages that may show any view
  (`anyAspect`), and file downloads served with
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
- **Browser frame** that provides, through `@i3cm/ui`: Markdown rendering with fixed sanitizer rules
  and wiki links, the front matter parser, the object view component, paging helpers, the version
  list with a selection event, `pageHref`, and page addresses with parameters (`context` and
  `context-change`). See [architecture](architecture.md#what-the-frame-provides).

The exact kernel and frame versions are given in the release notes of the module.

## Linking to the wiki

Other modules, the frame and outside texts (mails, discussions) link to the wiki with one of two
stable addresses:

| Form | Address | Stays valid |
|---|---|---|
| per object (preferred) | `<instance>/#p=wiki/main&a=_id&n=o:<uuid>` | as long as the object exists, also after renaming or moving |
| per place in a view | `<instance>/#p=wiki/main&a=<aspect>&n=<node>` | as long as the node exists |

Code builds the first form with `pageHref("wiki", "main", { a: "_id", n: "o:" + id })` from `@i3cm/ui` instead of assembling it; the frame's index tab offers
"Open in wiki" only when the page is available to the reader.
