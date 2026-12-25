# Documentation

The `wiki` module (namespace `wiki:`) lets people read the wiki that agents keep on i3cm objects.
Agents work on i3cm through a file system: every node of a view appears as a folder and as a
Markdown file `<name>.md`, whose front matter carries the object's identity, types, room, version
and attributes. The module shows exactly that file in the browser, for people, read-only, with the
Markdown files of the node below it. A search over everything the reader may read and a
search within long lists use the full-text index of the kernel.

[The frame](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md) is the browser
interface of the kernel.

In short: a page with one component `<wiki-viewer>` asks the kernel for a node of a view. For an
object it fetches the Markdown view (`GET /v1/aspects/{a}/index`), turns its front matter into a
collapsible object view and shows the body below; under it come the Markdown files of the node,
rendered, and the list of its children. Breadcrumbs, wiki links and relative links lead on to the
next node. The page reads through the public API with the reader's own session, so a person sees
exactly what they may read. The module stores nothing and writes nothing.

With the frame of kernel 0.12, which exports its Markdown renderer to
modules, text is rendered as Markdown and links can be followed; with an older frame the same module
shows text as plain text. A table of contents and images are planned. What is built
and what waits for whom is listed under [State](#state) and [Requires](#requires).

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

These pages describe version 0.3: the page of version 0.2 with a search among the children of a node
and an icon of the page for the frame.

How to read the words below:

- **Built** — in the code of this repository, today.
- **With the frame of kernel 0.12** — built in the module and working with the frame that comes with
  kernel 0.12 and later; an older frame lacks the part, and the module falls back.
- **Planned in the frame / in the kernel** — a delivery of someone else that their own documentation
  names as planned and that does not exist yet.
- **Wished of the frame / of the kernel** — something this module would use, asked for but not in
  their plans as published.
- **Planned in the module** — work in this repository that is not done yet.

Things that are not decided yet are listed under [Open questions](#open-questions).

**Built:**

- the page with its own address, shareable and with a working back button
  ([decision 0012](decisions/0012-the-page-keeps-its-own-address.md));
- the list of views, the start page of a view, breadcrumbs, the list of children (up to 5,000), with a search of its
  own when it is long ([decision 0024](decisions/0024-a-search-of-its-own-for-long-lists.md));
- a search over everything the reader may read, with its own address
  ([decision 0021](decisions/0021-one-search-over-everything.md));
- the object view from the front matter, collapsed to its top line, with a "Versions" button; the top
  line comes from the default views of the object's types
  ([decision 0022](decisions/0022-default-views-as-the-kernel-gives-them.md)), with their icons
  ([decision 0023](decisions/0023-icons-only-as-a-mask.md));
- the body and the Markdown files of a node below it
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md)), as plain text with every
  frame;
- files as downloads;
- an older version by address (`&v=`), with a band that says what is shown;
- errors and partial failures with a way to load again;
- two browser settings; nothing else stored;
- the page declared in the manifest by name and level (`main`, `work`), with the profile
  `wiki:reader` as its requirement
  ([decision 0006](decisions/0006-visible-through-an-empty-room.md)).

**With the frame of kernel 0.12:**

- text rendered as Markdown by the frame's renderer and sanitizer;
- links by path and by object id that can be followed, resolved in a bounded way, dead links marked
  ([decision 0008](decisions/0008-bounded-link-resolution.md),
  [decision 0015](decisions/0015-dead-links-lose-their-href.md));
- choosing a version in the frame's version list;
- `pageHref` for other modules that link to the wiki.

**Delivered in the frame (kernel 0.12.7):** a node context for a page opened for a node, for a view
of any module the reader can read. The page still reads `a`, `n` and `v` from its own address
([decision 0017](decisions/0017-no-page-flag-for-other-views.md)).

**Wished of the frame:** an event instead of rebuilding the page when the node changes; heading
anchors and a table of contents; an object view component and an error bar for modules, in place of the module's own; "Open in wiki" in the index tab. The fallbacks the
module carries until then are recorded in
[decision 0011](decisions/0011-first-increment-with-fallbacks.md).

**Planned in the module:** images shown as images (today as their alternative text,
[decision 0014](decisions/0014-images-as-alternative-text.md)); a preview for plain text files.

**Delivered in the kernel** (released, see its
[changelog](https://github.com/i3cm-org/i3cm-base/blob/main/CHANGELOG.md)):

- **Default views (used since 0.2).** Types describe how an object is shown: icon, name, a short
  description, fields and views
  ([API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#default-views)).
- **Search (used since 0.2).** A full-text index over the objects and `GET /v1/search`.
- **Files served safely (0.12.0).** Files are served with `nosniff` and a `sandbox`
  content security policy, as a second line of defence behind the page's own rule
  ([kernel decision
  0020](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/0020-stored-content-is-never-run-as-a-page.md)).
- **Pages by name and level, listed by profile (0.12.1).** The kernel reads the pages a
  module declares ([rules](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md#pages)),
  and `GET /v1/ui/pages` lists only the pages the caller may see
  ([API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#pages-of-the-user-interface)):
  the wiki page for people who hold `wiki:reader`.
- **Names in paths (0.12.2, faster since 0.12.5).** `children`, `entry` and the index (`_pathName`
  in the front matter) carry `pathName`, the name of a node in paths with collisions resolved as in
  the file system (for example `Plan ~2`). The page prefers it and falls back to `fallbackName`,
  then `name` ([decision 0018](decisions/0018-names-in-paths-from-the-kernel.md)).
- **Search and marker in the list of children (0.13.0-alpha.3).** `children` takes words (`q`, `prefix`), and
  every listing goes on by the header `I3cm-Next`
  ([decision 0024](decisions/0024-a-search-of-its-own-for-long-lists.md)).
- **An icon for each `work` page (0.13.0-alpha.3).** The module declares one; the frame does not show it yet.
- **The frame places the pages from that list (0.12.7).** The frame reads `GET /v1/ui/pages` at its
  start and offers `work` pages as buttons in its header, so the wiki page is offered only to the
  people the kernel lists it for. Guardians and tenant administrators are listed a page that
  requires profiles also when they hold none of them; drones and agents a person invited still need
  one ([decision 0006](decisions/0006-visible-through-an-empty-room.md),
  [tenant administration](tenant-admin/README.md#who-sees-the-page)).

Not part of version 0.3: editing, static export, differences between versions, comments.

## Requires

- **Kernel.** The module needs kernel 0.13.0, from the pre-release 0.13.0-alpha.3 on, against
  which it is built and tested. Kernels from 0.12.2 on that are older refuse to install it. It reads the routes listed under
  [what the module reads](architecture.md#what-the-module-reads), which the kernel's
  [REST API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md) describes.
  For kernel 0.12.8 or later there is version 0.2.4 of the module.
- **Browser frame.** Through
  [`@i3cm/ui`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
  the module
  needs the base class for components (`I3cmElement`), `el()` and the `api`, texts and language the
  frame hands to a component. Nothing else is required to run.
- **Used when the frame has it** (the frame of kernel 0.13.0-alpha.3 has all of them): the Markdown renderer
  `renderMarkdown`, the renderer for descriptions `renderDescription`, the version list
[`base-version-history`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#version-history)
  with its event `version-open`, and, for other
  modules, `pageHref`. With a frame that lacks the renderer, text is plain text; without the event,
  the version list works in its own form.

Version 0.3 is built for kernel 0.13.0. Its logic and its component are tested without a browser, the
component against the code of that kernel's frame; release notes are in the
[changelog](../CHANGELOG.md).

## Open questions

- **A node context for pages (delivered in the frame of kernel 0.12.7, not yet used by the
  page).** The frame passes the node for a view of any module the reader can read. Version 0.3
  still reads the address itself; using the context is planned for a later version. Wished beyond
  that: an event on changes instead of rebuilding the page. An earlier wish for a page flag
  in the kernel is withdrawn ([decision 0017](decisions/0017-no-page-flag-for-other-views.md)).
- **Further building blocks of the frame (wished, not delivered).** An object view component, an
  error bar for modules, heading anchors; see
  [architecture](architecture.md#what-the-frame-provides).
- **Sanitizer as a strict allow list (wished of the frame).** The module's rules name allowed
  elements and attributes ([decision 0003](decisions/0003-fixed-rules-for-rendering.md)); the
  frame's configuration works with a profile and a list of forbidden parts. Whether it changes is
  open.
- **Who sees the page (delivered in the module, the kernel and the frame; confirmed with kernel 0.12.10).**
  The kernel lists the page for people who hold `wiki:reader`, and since kernel 0.12.7 the frame
  offers it only to those listed. Guardians and tenant administrators are listed it without the
  profile; that question is settled. The room `wiki` stays, because a profile counts only if it
  grants something; see
  [decision 0006](decisions/0006-visible-through-an-empty-room.md).
- **"Open in wiki" in the index tab (wished of the frame).**
- **Front matter already parsed (wished of the kernel).** The kernel could return the front matter
  as JSON next to the file; then no parser is left in the browser.
- **Links by name only.** Meant to be resolved by the kernel once it offers a resolver; how several
  matches are handled is not decided. The kernel does not escape `|` and `]` in the targets of links
  it generates, so a node with such a name cannot be reached by its generated link.
- **Labels for attributes.** The kernel describes no labels; attributes are labelled with their
  names.
- **Icons where the API has another address.** The kernel names an icon by its path, which counts from
  the address of the page. Where the API is served under another address, icons stay empty; the frame
  does not hand its own base to modules.
- **Three characters to search while typing.** Provisional, like the wait of 150 ms after the last
  key ([decision 0021](decisions/0021-one-search-over-everything.md)).
- **Size limit for Markdown files.** 1 MiB is provisional and is set after measuring
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md)).
- **A page next to the frame's navigation tree (planned in the frame).** The page
  would get less width and stand beside the frame's tree; the layout of the page assumes full width.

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

Code builds the first form with the frame's
[`pageHref`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
from `@i3cm/ui` (the frame of kernel 0.12)
instead of assembling it: `pageHref("wiki", "main", { a: "_id", n: "o:" + id })`. It encodes `:`;
the page reads that. The module exports no helper of its own. If the module is not active in the
tenant, the frame shows that the page is not available. With an older frame that rewrites the
address before the module is loaded, an address opened in a new tab can lose parameters. A readable
path form (`&path=/…`) may be added later; the two forms above stay valid.
