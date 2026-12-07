# Architecture

The module is browser code and a manifest. It has no types, no views, no operations, no hooks, no
account and no WebAssembly component. Everything it shows comes from the kernel through the public
API. It renders with what the browser frame offers through `@i3cm/ui` and, where the frame does not
offer a part yet, with a small fallback of its own
([decision 0011](decisions/0011-first-increment-with-fallbacks.md)). How modules work in general is
in the kernel's [architecture](https://github.com/i3cm-org/i3cm-base/blob/main/docs/architecture.md)
and [module guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md).

```mermaid
flowchart LR
  subgraph Module["i3cm/ (this repo)"]
    M["module.ts<br/>room, profile"]
    U["ui/wiki.html + ui/wiki.ts<br/>&lt;wiki-viewer&gt;"]
    L["ui/*.ts without DOM<br/>address, front matter, links,<br/>object view model, errors, settings"]
    I["i18n/de.ftl, en.ftl"]
  end
  subgraph Frame["Browser frame (@i3cm/ui)"]
    B["I3cmElement, el, api, texts"]
    MD["renderMarkdown<br/>(used when exported)"]
    V["version list"]
  end
  K["Kernel<br/>views, objects, versions,<br/>rooms, rights"]
  M --> K
  U --> L
  U --> B
  U -.-> MD
  U --> V
  U -->|public API, reader's session| K
```

## Declarative part (`i3cm/`)

| File | Content |
|---|---|
| [`module.ts`](../i3cm/module.ts) | Name `wiki`, `requires: ["base"]`; the room `wiki`; the profile `reader` |
| [`ui/wiki.html`](../i3cm/ui/wiki.html) | `<template data-page="wiki">` holding only `<wiki-viewer>`; no code, no inline styles. The template is what makes the page |
| [`ui/wiki.ts`](../i3cm/ui/wiki.ts) | the component `<wiki-viewer>` |
| [`ui/address.ts`](../i3cm/ui/address.ts), [`frontmatter.ts`](../i3cm/ui/frontmatter.ts), [`links.ts`](../i3cm/ui/links.ts), [`object-view-model.ts`](../i3cm/ui/object-view-model.ts), [`errors.ts`](../i3cm/ui/errors.ts), [`settings.ts`](../i3cm/ui/settings.ts) | its logic without DOM, as pure functions |
| [`i18n/de.ftl`](../i3cm/i18n/de.ftl), [`i18n/en.ftl`](../i3cm/i18n/en.ftl) | page title and all messages |

**Planned for the manifest:** an entry for the page `main` on the level `work` (the level of pages
for everyday work), once the kernel reads pages by name and level, and the module's first colour in
the colour scheme. The page is declared without a flag for views of other modules
([decision 0017](decisions/0017-no-page-flag-for-other-views.md)).

**Why a room and a profile without data (proposed, see [open questions](README.md#open-questions)).**
A module page is shown to the people who can see the module. A module with no objects of its own
needs a room that people may read so that it counts as visible: the room `wiki` stays empty, and the
profile `wiki:reader` grants read on it. See
[decision 0006](decisions/0006-visible-through-an-empty-room.md).

## What the module reads

| Purpose | Request |
|---|---|
| The views to choose from | `GET /v1/aspects` |
| The tenant and the account, for the browser settings | `GET /v1/me` |
| A node's entry: name, type, id; for the root, groups, folders and objects | `GET /v1/aspects/{a}/entry?node=<node>[&name=<name>]` |
| The Markdown view of an object, as the file system shows it, also at a version | `GET /v1/aspects/{a}/index?node=<node>&name=<name>[&at=<version>]` |
| The children of a node, 1,000 at a time | `GET /v1/aspects/{a}/children?node=<node>&limit=1000[&after=<node>][&offset=<n>]` |
| Breadcrumbs | `GET /v1/aspects/{a}/path` |
| The chain of nodes for an object id | `POST /v1/aspects/{a}/locate` |
| The name of a room | `GET /v1/rooms/{id}/path` |
| Order and kind of attributes | `GET /v1/types/{t}` |
| The object at an older version | `GET /v1/objects/{id}?at=<version>` |
| A file: a download, or a Markdown file of the node as text | `GET /v1/aspects/{a}/file?node=<holding node>&name=<name>`, fetched by script, never opened as a page |

The list of versions is requested by the frame's version list, not by the module.

All requests go through the frame's `api` with the reader's session. The server decides what the
reader may see; the module decides nothing about rights
([decision 0004](decisions/0004-read-through-the-public-api.md)). What the page keeps in memory is
bound to the sign-in ([decision 0016](decisions/0016-caches-bound-to-the-sign-in.md)).

## What the frame provides

The module ships no Markdown library and no sanitizer of its own
([decision 0002](decisions/0002-render-in-the-browser.md)), and it imports only `@i3cm/ui` and its
own files.

**Used today:**

- `I3cmElement` and `el()` for the component and its DOM; the `api`, the texts (`t`) and the
  language the frame hands to the component.
- `renderMarkdown(md, { wiki: true, t })`, **if `@i3cm/ui` exports it**: rendering with the frame's
  sanitizer and wiki links, which hands node targets back to the page as `#link:` addresses. The page
  looks for the export when it runs. Without it, text is shown as plain text.
- `base-version-history`, the frame's version list, if the frame defines it.

**Done by the module itself until the frame delivers it** (each a fallback that is replaced then):

| Part | Today in the module | Planned in the frame |
|---|---|---|
| page address | read from and written to the browser's address by the page ([decision 0012](decisions/0012-the-page-keeps-its-own-address.md)) | the frame passes `a`, `n` and `v` as the page's context for every view the reader can read, and sends `context-change` instead of rebuilding the page |
| view file | split and parsed in [`frontmatter.ts`](../i3cm/ui/frontmatter.ts) | a parser in the frame, or front matter already parsed by the kernel (requested) |
| object view | built by the page from [`object-view-model.ts`](../i3cm/ui/object-view-model.ts) | an object view component |
| paging | a loop in [`wiki.ts`](../i3cm/ui/wiki.ts) | paging helpers with a "truncated" result |
| error bar | an element of the page | an error bar modules can use |
| choosing a version | the version list in its current form; versions by address | a selection mode that reports the chosen version (`version-open`) |
| address for other modules | none; the [two address forms](README.md#linking-to-the-wiki) are stable | `pageHref(module, name, { a, n, v })`, and "Open in wiki" in the frame's index tab |
| anchors, table of contents | none | heading anchors and a heading list in the renderer |

The planned parts are agreed with the maintainers of the frame to different degrees; none of them is
a fact of a released frame until the module's release notes say so.

## How a node is shown

The component asks for the node's entry and its breadcrumbs, then, in parallel, for the view file
(objects only) and the children. From these it shows the heading, the object view, the body, the
Markdown files found among the children, and the list of children. Each step carries a counter;
answers to an older step are dropped. A part that fails leaves the rest
([decision 0020](decisions/0020-a-part-that-fails-leaves-the-rest.md)). The details are in
[the wiki page](developer/ui.md#loading-a-node).

## Search (planned for 0.12)

The kernel indexes its objects, not the Markdown files it generates from them: the texts and the
explicit attributes of every object, with its types and room, per language and with a rank, keeps
the index up to date in the same transaction as each change, and checks the reader's rights for
every hit. The wiki page is to use that search endpoint:

- a search field above the page, searching the current view by default and everything on request;
- words in the texts and attribute values (for example `status: open`, the same names the front
  matter shows), combinable;
- hits as a list with name, type and the matching passage, each a link to the object shown as a wiki
  page.

The module builds no index of its own and filters nothing itself; what the reader may not read is
not found. Nothing of the search is built in the module yet; the page address already carries the
query (`&q=`).

## Later

- The main text of an object appears in the view file as soon as the kernel puts it there; until
  then the page shows the Markdown files of the node
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md)).
- The body of an older version needs the view at a version. The page already asks for it (`at=`)
  and checks the `_version` it gets back: while the kernel still returns the current state, the page
  shows the attributes of the chosen version and says that the body is current. Once the kernel
  serves older views, the full older state appears with no change to the module
  ([decision 0007](decisions/0007-versions-attributes-first.md)).
- Names in paths come from the kernel (`pathName`) as soon as it delivers the field
  ([decision 0018](decisions/0018-names-in-paths-from-the-kernel.md)).
- Images are shown as images ([decision 0014](decisions/0014-images-as-alternative-text.md)).
- Links by name only (no path) resolve through the kernel once it offers a resolver (open question).
- Frozen states and states that arrive through git appear as further sources in the version list.
