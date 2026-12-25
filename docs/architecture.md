# Architecture

The module is browser code and a manifest. It has no types, no views, no operations, no hooks, no
account and no WebAssembly component. Everything it shows comes from the kernel through the public
API. It renders with what the browser frame offers through
[`@i3cm/ui`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
and, where the frame does not offer a part, with a small fallback of its own
([decision 0011](decisions/0011-first-increment-with-fallbacks.md)). How modules work in general is
in the kernel's [architecture](https://github.com/i3cm-org/i3cm-base/blob/main/docs/architecture.md)
and [module guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md).

```mermaid
flowchart LR
  subgraph Module["i3cm/ (this repo)"]
    M["module.ts<br/>room, profile, page"]
    U["ui/wiki.html + ui/wiki.ts<br/>&lt;wiki-viewer&gt;"]
    L["ui/*.ts without DOM<br/>address, front matter, links,<br/>object view model, errors, settings"]
    I["i18n/de.ftl, en.ftl"]
  end
  subgraph Frame["Browser frame (@i3cm/ui)"]
    B["I3cmElement, el, api, texts"]
    MD["renderMarkdown<br/>(used when exported)"]
    V["version list<br/>(used when defined)"]
  end
  K["Kernel<br/>views, objects, versions,<br/>rooms, rights"]
  M --> K
  U --> L
  U --> B
  U -.-> MD
  U -.-> V
  U -->|public API, reader's session| K
```

## Declarative part (`i3cm/`)

| File | Content |
|---|---|
| [`module.ts`](../i3cm/module.ts) | Name `wiki`, `requires: ["base"]`; the room `wiki`; the profile `reader`; `pages`: the page `main` on the level `work`, requiring the profile `reader` |
| [`ui/wiki.html`](../i3cm/ui/wiki.html) | `<template data-page="wiki">` holding only `<wiki-viewer>`; no code, no inline styles. The template is what makes the page |
| [`ui/wiki.ts`](../i3cm/ui/wiki.ts) | the component `<wiki-viewer>`: address, loading, choice of views, breadcrumbs, children, search |
| [`ui/content.ts`](../i3cm/ui/content.ts) | the content of one node: heading, bands, object view, body, Markdown files, links, downloads |
| [`ui/address.ts`](../i3cm/ui/address.ts), [`frontmatter.ts`](../i3cm/ui/frontmatter.ts), [`links.ts`](../i3cm/ui/links.ts), [`object-view-model.ts`](../i3cm/ui/object-view-model.ts), [`errors.ts`](../i3cm/ui/errors.ts), [`settings.ts`](../i3cm/ui/settings.ts) | its logic without DOM, as pure functions |
| [`ui/reads.ts`](../i3cm/ui/reads.ts) | every request to the views (`/v1/aspects…`), one function per route, without state |
| [`i18n/de.ftl`](../i3cm/i18n/de.ftl), [`i18n/en.ftl`](../i3cm/i18n/en.ftl) | page title and all messages |

**The page in the manifest.** `pages` declares the page `main` on the level `work` (the level of
pages for everyday work) with `requires: { profiles: ["reader"] }`, following the kernel's
[rules for pages](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md#pages). The
icon of the page needs kernel 0.13.0-alpha.3. The page is declared
without a flag for views of other modules
([decision 0017](decisions/0017-no-page-flag-for-other-views.md)).

**Planned for the manifest:** the module's first colour in the colour scheme.

**Why a room and a profile without data.**
The profile `wiki:reader` decides who is listed the page; the room `wiki` stays empty and exists
only so that the profile has something to grant, because the kernel does not count a profile that
grants nothing. The kernel's list of pages (`GET /v1/ui/pages`,
[API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#pages-of-the-user-interface))
names the page only for people who hold the profile, directly or through a profile that includes
it, in any room, and for guardians and tenant administrators also without it. Since kernel 0.12.7
the frame takes its pages from that list and offers the page only to the people listed. See
[decision 0006](decisions/0006-visible-through-an-empty-room.md).

## What the module reads

The routes are described in the kernel's [REST
API](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md).

| Purpose | Request | Described under |
|---|---|---|
| The views to choose from | `GET /v1/aspects` | [Endpoints](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#endpoints) |
| The tenant and the account, for the browser settings | `GET /v1/me` | [Endpoints](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#endpoints) |
| A node's entry: name, type, id; for the root, groups, folders and objects | `GET /v1/aspects/{a}/entry?node=<node>[&name=<name>]` | [Functions of a node](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#functions-of-a-node) |
| The Markdown view of an object, as the file system shows it | `GET /v1/aspects/{a}/index?node=<node>&name=<name>[&at=<version>]`. The kernel ignores `at` today and returns the current state; the page sends it for an older version and checks `_version` in the answer ([decision 0007](decisions/0007-versions-attributes-first.md), see [Later](#later)) | [Functions of a node](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#functions-of-a-node) |
| The children of a node, 1,000 at a time | `GET /v1/aspects/{a}/children?node=<node>&limit=1000[&after=<marker>]`; the next marker in the header `I3cm-Next` | [Functions of a node](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#functions-of-a-node) |
| The children of a node that a search finds | `GET /v1/aspects/{a}/children?node=<node>&q=<words>&prefix=true&limit=100[&after=<marker>]`; the next marker in the header `I3cm-Next` | [Search slot of lists](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#search-slot-of-lists) |
| Breadcrumbs | `GET /v1/aspects/{a}/path` | [Functions of a node](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#functions-of-a-node) |
| The chain of nodes for an object id | `POST /v1/aspects/{a}/locate` | [Locating objects](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#locating-objects) |
| The name of a room | `GET /v1/rooms/{id}/path` | [Rooms and placements](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#rooms-and-placements) |
| Order and kind of attributes | `GET /v1/types/{t}` | [Endpoints](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#endpoints) |
| The object at an older version | `GET /v1/objects/{id}?at=<version>` | [Versions and conflicts](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#versions-and-conflicts) |
| A file: a download, or a Markdown file of the node as text | `GET /v1/aspects/{a}/file?node=<holding node>&name=<name>`, fetched by script, never opened as a page | [Functions of a node](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#functions-of-a-node) |
| The search, 20 hits at a time | `GET /v1/search?q=<words>&prefix=true&limit=20&views=declared[&all=true][&after=<marker>]` | [Full-text search](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#full-text-search) |
| How an object is shown, per type | `GET /v1/objects/{id}/default-views` | [Default views](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#default-views) |
| Whether an object is frozen; whether what a frozen object points to can be read today (only the status counts) | `GET /v1/objects/{id}` | [Objects](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#objects-bodies-and-answers) |

The list of versions is requested by the frame's
[version
list](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#version-history), not by
the module.

All requests go through the frame's `api` with the reader's session. The server decides what the
reader may see; the module decides nothing about rights
([decision 0004](decisions/0004-read-through-the-public-api.md)). What the page keeps in memory is
bound to the sign-in ([decision 0016](decisions/0016-caches-bound-to-the-sign-in.md)).

## What the frame provides

The module ships no Markdown library and no sanitizer of its own
([decision 0002](decisions/0002-render-in-the-browser.md)), and it imports only `@i3cm/ui` and its
own files.

**Always used:**

- `I3cmElement` and `el()` for the component and its DOM; the `api`, the texts (`t`) and the
  language the frame hands to the component.

**Used when the frame has it** (the frame of kernel 0.13.0-alpha.3 has all; an older frame may not):

- `renderMarkdown(md, { wiki: true, t })`: rendering with the frame's sanitizer and wiki links,
  which hands node targets back to the page as `#link:` addresses. The page looks for the export
  when it runs. Without it, or if it throws, text is shown as plain text.
- `renderDescription(md)`: the same for the description of a default view, without links and images.
  Without it the description is plain text.
- `objectHref(id)`: the address of an object in the application, for the link "Open object". Without it
  the link is missing.
-
  [`base-version-history`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#version-history),
  the frame's version list, with the property
  `selectOnly` and the event `version-open`. With them, choosing a version in the list is a step of
  the page. With an older list that reports nothing, the list shows older states itself.

**In the frame of kernel 0.12, for other modules:** `pageHref(module, name, { a, n, v })` builds an
address of the page; see [linking to the wiki](README.md#linking-to-the-wiki).

**In the frame of kernel 0.12, not used by the page:**

- `splitFrontMatter` splits off the front matter block; the page needs the lines parsed and the
  lines that do not parse, so it keeps [`frontmatter.ts`](../i3cm/ui/frontmatter.ts).
- `fetchAll` and `loadBatches` page through lists by position; the children of a node are paged by
  key (`after`), so the page keeps its own loop.
- `pageHref`: the page writes its own addresses, with `/` and `:` unencoded
  ([decision 0012](decisions/0012-the-page-keeps-its-own-address.md)).

**Done by the module itself** ([decision 0011](decisions/0011-first-increment-with-fallbacks.md)):

| Part | In the module | Planned or wished elsewhere |
|---|---|---|
| page address | read from and written to the browser's address by the page | the frame is to pass `a`, `n` and `v` as the page's context for every view the reader can read, and send `context-change` instead of rebuilding the page. A node context for pages is delivered in the frame since kernel 0.12.7 and not yet used by the page; the rest is wished |
| view file | split and parsed in [`frontmatter.ts`](../i3cm/ui/frontmatter.ts) | front matter already parsed by the kernel (wished) |
| object view | built by the page from [`object-view-model.ts`](../i3cm/ui/object-view-model.ts) | an object view component in the frame (wished) |
| paging of children | a loop in [`wiki.ts`](../i3cm/ui/wiki.ts) | stays |
| error bar | an element of the page | an error bar modules can use (wished) |
| anchors, table of contents | none | heading anchors and a heading list in the frame's renderer (wished) |
| "Open in wiki" in the frame's index tab | none | wished of the frame |

None of these parts exists yet.

## How a node is shown

The component asks for the node's entry and its breadcrumbs, then, in parallel, for the view file
(objects only) and the children. From these it shows the heading, the object view, the body, the
Markdown files found among the children, and the list of children. The text of an object does not wait for
its children: these follow below it. Each step carries a counter;
answers to an older step are dropped. A part that fails leaves the rest
([decision 0020](decisions/0020-a-part-that-fails-leaves-the-rest.md)). The details are in
[the wiki page](developer/ui.md#loading-a-node).

## Search

The kernel indexes its objects, not the Markdown files it generates from them, and checks the
reader's rights for every hit. The page builds no index and filters nothing itself; what the reader
may not read is not found. [`search.ts`](../i3cm/ui/search.ts) builds the request and turns the
answer into hits, count and notes; [`wiki.ts`](../i3cm/ui/wiki.ts) shows them in place of the node,
which stays in the page, hidden.

- One request runs at a time. A new one gives up the older one, and a counter of its own drops an
  answer that arrives all the same. Loading a node and searching do not disturb each other.
- Hits come with default views as the types declare them (`views=declared`), so typing runs no code of
  modules. The full default view is asked for when the object is opened.
- For each page of hits one `locate` request finds their nodes in the view shown; until it is
  answered, and for objects outside that view, a hit leads to its lasting address.

The reasons are in [decision 0021](decisions/0021-one-search-over-everything.md), the behaviour in
[the wiki page](developer/ui.md#search).

## Later

- The main text of an object appears in the view file as soon as the kernel puts it there; until
  then the page shows the Markdown files of the node
  ([decision 0013](decisions/0013-markdown-files-below-the-body.md)).
- The body of an older version needs the view at a version. The page already asks for it (`at=`)
  and checks the `_version` it gets back: while the kernel still returns the current state, the page
  shows the attributes of the chosen version and says that the body is current. Once the kernel
  serves older views, the full older state appears with no change to the module
  ([decision 0007](decisions/0007-versions-attributes-first.md)).
- Images are shown as images ([decision 0014](decisions/0014-images-as-alternative-text.md)).
- Links by name only (no path) resolve through the kernel once it offers a resolver (open question).
- Frozen states and states that arrive through git appear as further sources in the version list.
