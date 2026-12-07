# Documentation

The `wiki` module (namespace `wiki:`) lets people read the wiki that agents keep on i3cm objects.
Agents work on i3cm through a file system: every node of a view appears as a folder and as a
Markdown file `<name>.md`, whose front matter carries the object's identity, types, room, version
and attributes. The module shows exactly that file in the browser, for people, read-only, with the Markdown files
of the node below it, and
(planned for 0.12) lets them search in milliseconds by words and attribute values, through the kernel's full-text index
over the objects behind the wiki.

The frame is the browser interface of the kernel (see the [browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md)).

In short: a page with one component `<wiki-viewer>` asks the kernel for a node of a view. For an
object it fetches the Markdown view (`GET /v1/aspects/{a}/index`), turns its front matter into a
collapsible object view and shows the body below; under it come the Markdown files of the node,
rendered, and the list of its children. Breadcrumbs, wiki links and relative links lead on to the
next node. The page reads through the public API with the reader's own session, so a person sees
exactly what they may read. The module stores nothing and writes nothing.

This is the first increment. It runs on the browser frame as it is: text is rendered as Markdown
when the frame exports its renderer and is shown as plain text until then; the table of contents,
images, the choice of a version in the list and the search are planned. What is built and what waits
for whom is listed under [State](#state) and [Requires](#requires).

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

These pages describe the first increment of module version 0.1.0, as it is built. Things that
depend on a delivery of the frame or the kernel are marked **planned** where they occur; things that
are not decided yet are listed under [Open questions](#open-questions).

**Built:**

- the page with its own address, shareable and with a working back button
  ([decision 0012](decisions/0012-the-page-keeps-its-own-address.md));
- the list of views, the start page of a view, breadcrumbs, the list of children (up to 5,000);
- the object view from the front matter, collapsed to its top line, with a "Versions" button;
- the body, rendered by the frame's renderer when the frame exports it, as plain text otherwise;
- the Markdown files of a node below its body
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md));
- links by path and by object id, resolved in a bounded way; dead links marked; files as downloads;
- an older version by address (`&v=`), with a band that says what is shown;
- errors and partial failures with a way to load again;
- two browser settings; nothing else stored.

**Planned, waiting for the frame:** rendered Markdown wherever the renderer is not exported yet;
choosing a version in the list; heading anchors and the table of contents; the frame's object view
component, paging helpers and error bar in place of the module's own; the address passed to the page
as context for every view the reader can read; `pageHref` and "Open in wiki" in the index tab.
The fallbacks the module carries until then are recorded in
[decision 0011](decisions/0011-first-increment-with-fallbacks.md).

**Planned in the module:** images shown as images (today as their alternative text,
[decision 0014](decisions/0014-images-as-alternative-text.md)); a preview for plain text files.

**Planned for 0.12, with the kernel:**

- **Standard view per type.** The kernel describes, per type, how an object is shown: icon, label, a
  short description and its most important views. The top line of the object view is built from it,
  one line per type that has one; opened, it shows the description and links to those views. Until
  then the top line shows name, types, room and version.
- **Search.** The kernel builds the full-text index over its objects and the search endpoint; the
  wiki page offers a search over the current view, and the frame's main view a search over
  everything. There is no search field in the page yet.
- **Names in paths.** The kernel is to deliver `pathName`, the name of a node in paths with
  collisions resolved as in the file system. The page prefers it when it is there and falls back to
  the names the lists carry today
  ([decision 0018](decisions/0018-names-in-paths-from-the-kernel.md)).

Not part of version 0.1: editing, static export, differences between versions, comments.

## Requires

- **Kernel.** The module is meant for kernel 0.12, which brings module pages with a name and a
  level. It reads the routes listed under
  [what the module reads](architecture.md#what-the-module-reads).
- **Browser frame.** Through `@i3cm/ui` the module needs the base class for components
  (`I3cmElement`), `el()` and the `api`, texts and language the frame hands to a component. It uses
  the frame's Markdown renderer (`renderMarkdown`) when `@i3cm/ui` exports it, and the frame's
  version list (`base-version-history`) when the frame defines it. Nothing else is required to run.
- **Not required, used when delivered:** the building blocks listed under
  [what the frame provides](architecture.md#what-the-frame-provides).

Which kernel and frame versions a release was tested with, and whether that frame exports the
renderer, is given in the release notes of the module.

## Open questions

- **Address parameters from outside (specified in the frame, not delivered).** The frame is to pass
  the page its address (`a`, `n`, `v`) as context for every view whose node the reader can read, and
  to leave parameters it does not know in place. Until then the page reads the address itself, and
  an address opened in a new tab can lose parameters, depending on the frame version. An earlier
  request for a page flag in the kernel is withdrawn
  ([decision 0017](decisions/0017-no-page-flag-for-other-views.md)).
- **Building blocks of the frame (agreed in part, not delivered).** Export of the renderer, object
  view component, paging helpers, error bar for modules, selection mode of the version list,
  `pageHref`, heading anchors. When each arrives is open; see
  [architecture](architecture.md#what-the-frame-provides).
- **Sanitizer as a strict allow list (requested of the frame).** The module's rules name allowed
  elements and attributes ([decision 0003](decisions/0003-fixed-rules-for-rendering.md)); the
  frame's configuration works with a profile and a list of forbidden parts. Whether it changes is
  open; the module's tests check the result, not the form of the configuration.
- **File headers (approved, not yet released).** The kernel is to serve files with
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`. Until a kernel release
  contains this, the page's own rule (files never open as a page) is the only protection.
- **How the page becomes visible (proposed).** An empty room and a reader profile, or an explicit
  form in the kernel for pages without requirements; see
  [decision 0006](decisions/0006-visible-through-an-empty-room.md).
- **"Open in wiki" in the index tab (proposed).** Requested from the frame, not yet agreed.
- **Front matter already parsed (proposed).** The kernel could return the front matter as JSON next
  to the file; then no parser is left in the browser. Requested, not accepted.
- **Links by name only.** Meant to be resolved by the kernel once it offers a resolver; how several
  matches are handled is not decided. The kernel does not escape `|` and `]` in the targets of links
  it generates, so a node with such a name cannot be reached by its generated link.
- **Labels for attributes.** The kernel describes no labels; attributes are labelled with their
  names.
- **Size limit for Markdown files.** 1 MiB is provisional and is set after measuring
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md)).
- **A page next to the frame's navigation tree (proposed in the frame, not decided).** The page
  would get less width and stand beside the frame's tree; the layout of the page assumes full width
  until this is decided.

## Linking to the wiki

Other modules, the frame and outside texts (mails, discussions) link to the wiki with one of two
stable addresses:

| Form | Address | Stays valid |
|---|---|---|
| per object (preferred) | `<instance>/#p=wiki/main&a=_id&n=o:<uuid>` | as long as the object exists, also after renaming or moving |
| per place in a view | `<instance>/#p=wiki/main&a=<aspect>&n=<node>` | as long as the node exists |

The page writes addresses with `/` and `:` unencoded, as shown, and reads the encoded form
(`#p=wiki%2Fmain&a=_id&n=o%3A<uuid>`) as well; both lead to the same node
([decision 0012](decisions/0012-the-page-keeps-its-own-address.md)). Use lower case for the uuid.

For code, a helper `pageHref("wiki", "main", { a: "_id", n: "o:" + id })` in `@i3cm/ui` is planned
in the frame; it does not exist yet, and the module exports no helper of its own. If the module is
not active in the tenant, the frame shows that the page is not available. With a frame that does not
know named pages, the page is `#p=wiki` instead of `#p=wiki/main`. Opened from outside (new tab,
bookmark), an address can lose parameters until the frame passes them through; see
[Open questions](#open-questions). A readable path form (`&path=/…`) may be added later; the two
forms above stay valid.
