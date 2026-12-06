# Documentation

The `wiki` module (namespace `wiki:`) lets people read the wiki that agents keep on i3cm objects.
Agents work on i3cm through a file system: every node of a view appears as a folder and as a
Markdown file `<name>.md`, whose front matter carries the object's identity, types, room, version
and attributes. The module shows exactly that file in the browser, for people, read-only.

In one paragraph: a page `main` with one component `<wiki-viewer>` fetches the Markdown view of a
node from the kernel (`GET /v1/aspects/{a}/index`), turns its front matter into a collapsible
object view, renders the body as Markdown through the frame's shared renderer, lists the node's
children, and follows wiki links and relative links to the next node. It reads through the public
API with the reader's own session, so a person sees exactly what they may read. Older versions show
the attributes of that state. The module stores nothing and writes nothing.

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

These pages describe module version 0.1.0, built against the kernel 0.12 line. Things that depend
on later kernel versions are marked **later** where they occur.
