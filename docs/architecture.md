# Architecture

The module is browser code and a manifest. It has no types, no views, no operations, no hooks, no
account and no WebAssembly component. Everything it shows comes from the kernel through the public
API; everything it renders goes through building blocks of the browser frame (`@i3cm/ui`). How
modules work in general is in the kernel's
[architecture](https://github.com/i3cm-org/i3cm-base/blob/main/docs/architecture.md) and
[module guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/modules.md).

```mermaid
flowchart LR
  subgraph Module["i3cm/ (this repo)"]
    M["module.ts<br/>room, profile, page"]
    U["ui/wiki.html + ui/*.ts<br/>&lt;wiki-viewer&gt;"]
    I["i18n/de.ftl, en.ftl"]
  end
  subgraph Frame["Browser frame (@i3cm/ui)"]
    MD["markdown<br/>render, sanitize, wiki links,<br/>front matter parser"]
    OV["object view component"]
    F["fetching<br/>paging, batches"]
    V["version list"]
  end
  K["Kernel<br/>views, objects, versions,<br/>rooms, rights"]
  M --> K
  U --> MD
  U --> OV
  U --> F
  U --> V
  U -->|public API, reader's session| K
```

## Declarative part (`i3cm/`)

| File | Content |
|---|---|
| `module.ts` | Name `wiki`, `requires: ["base"]`; the room `wiki`; the profile `reader`; the page `main` on the level `work` (with `anyAspect: true` once the kernel offers it, see [open questions](README.md#open-questions)); the module's first colour in the colour scheme |
| `ui/wiki.html` | `<template data-page="wiki">` holding only `<wiki-viewer>`; no code, no inline styles |
| `ui/wiki.ts` and the files it imports | the component and its logic without DOM (address, object view model, error mapping) |
| `i18n/{de,en}.ftl` | page title and all messages |

**Why a room and a profile without data (proposed, see [open questions](README.md#open-questions)).**
A module page is shown to the people who can see the module. A module with no objects of its own
needs a room that people may read so that it counts as visible: the room `wiki` stays empty, and the profile `wiki:reader` grants read on it. See
[decision 0006](decisions/0006-visible-through-an-empty-room.md).

## What the module reads

| Purpose | Request |
|---|---|
| The views to choose from | `GET /v1/aspects` |
| The tenant and the account, for the browser settings | `GET /v1/me` |
| The Markdown view of a node, as the file system shows it, also at a version | `GET /v1/aspects/{a}/index?node=<node>&name=<name>[&at=<version>]` |
| The node itself, its name and its children | `GET /v1/aspects/{a}/node`, `GET /v1/aspects/{a}/children` |
| Breadcrumbs | `GET /v1/aspects/{a}/path` |
| The chain of nodes for an object id | `POST /v1/aspects/{a}/locate` |
| The name of a room | `GET /v1/rooms/{id}/path` |
| Labels and order of attributes | `GET /v1/types/{t}` |
| Versions, and the attributes of an older version | `GET /v1/objects/{id}/versions`, `GET /v1/objects/{id}?at=<version>` |
| A file a page links to | `GET /v1/aspects/{a}/file`, fetched by script, never opened as a page |

All requests go through the frame's `api` with the reader's session. The server decides what the
reader may see; the module decides nothing about rights
([decision 0004](decisions/0004-read-through-the-public-api.md)).

## What the frame provides

The module does not ship a Markdown library or a sanitizer of its own. The frame exports, through
`@i3cm/ui`:

- **markdown:** `parseView` and `renderMarkdown`: rendering with marked and a fixed DOMPurify
  configuration, heading anchors and the heading list for the table of contents
  (marked-gfm-heading-id), wiki links as a small marked extension, and the parser for the kernel's
  front matter format. The frame's own index tab uses the same functions, so both show a node the
  same way.
- **object view:** `<base-object-view>`, a collapsible component that takes the parsed front matter.
- **fetching:** `fetchAll` and `loadBatches`, paging through lists and loading objects in batches,
  with a `truncated` result.
- **version list:** `base-version-history` in its selection mode, which reports the chosen version
  (event `version-open`).
- **page context:** the page receives `a`, `n` and `v` as `context` and is told of changes by
  `context-change`, without being rebuilt. For views of other modules this needs the page flag
  `anyAspect` (proposed); until then the page reads the address itself.
- **`pageHref(module, name, { a, n, v })`:** builds a page address, correctly encoded; the stable
  address of an object in the wiki is `pageHref("wiki", "main", { a: "_id", n: "o:" + id })`.
- **index tab (proposed):** offers "Open in wiki" with that address when the page is in the
  reader's page list. Requested from the frame; not yet agreed.
- **error bar:** messages instead of dialogs.

## Search (planned for 0.12)

The kernel indexes its objects, not the Markdown files it generates from them: the texts and the
explicit attributes of every object, with its types and room, per language and with a rank, keeps the index up to date in the same transaction as each change, and checks the reader's
rights for every hit. The wiki page uses that search endpoint:

- a search field above the page, searching the current view by default and everything on request;
- words in the texts and attribute values (for example `status: open`, the same names the front
  matter shows), combinable;
- hits as a list with name, type and the matching passage, each a link to the object shown as a wiki
  page.

The module builds no index of its own and filters nothing itself; what the reader may not read is
not found.

## Later

- The body of a wiki page (the main text below the front matter) appears in the view as soon as the
  kernel puts it there; the module needs no change for it.
- The body of an older version needs the view at a version. The page already asks for it (`at=`)
  and checks the `_version` it gets back: while the kernel still returns the current state, the page
  shows the attributes of the chosen version and says that the body is current. Once the kernel serves
  older views, the full older state appears with no change to the module.
- Links by name only (no path) resolve through the kernel once it offers a resolver (open question).
- Frozen states and states that arrive through git appear as further sources in the version list.
