# The wiki page

This page describes what the page `wiki/main` shows and how it behaves: address, loading, object
view, body, links, children, versions, safety, errors and keyboard use. The frame (the browser
interface of the kernel), its building blocks and the rules for module pages are described in the
kernel's [browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md).
What the page needs from kernel and frame is listed under [Requires](../README.md#requires).

## Page and component

- `i3cm/ui/wiki.html` holds `<template data-page="wiki">` with `<wiki-viewer></wiki-viewer>` and
  nothing else. A template without `data-name` is the page `main` on the level `work` (the level of
  pages for everyday work).
- `<wiki-viewer>` is a `WikiViewer extends I3cmElement` from `@i3cm/ui`. It imports only `@i3cm/ui`
  and files of this module. The module area carries `data-module="wiki"`.
- The component builds its DOM with `el()` and `textContent`, or takes the fragment the frame's
  Markdown renderer returns; it never assigns other HTML.

## Address

```
#p=wiki/main&a=<aspect>&n=<node>[&v=<version>]
```

- `a` and `n` name the node, as everywhere in the frame. `_id` with `o:<uuid>` reaches any object.
  `v` selects an older version (see [Versions](#versions)).
- The frame passes `a`, `n` and `v` to the page as its `context` and does not rebuild the page when
  they change; it sends `context-change` instead, and the page loads the new node. For views of
  other modules the frame does this once the page flag `anyAspect` exists (an
  [open question](../README.md#open-questions)); until then the page reads the address itself.
- The page changes the address by assigning `location.hash`: one history entry per step, so
  addresses can be shared and the browser's back button works.
- An address that is not valid (empty node, a version that is not a number) leads to the choice of
  views with the notice "address not valid".
- A newer step makes the answers to older steps void: only the latest step changes the page.

## Search (planned for 0.12)

A search field above the page sends the query to the kernel's full-text search, limited to the
current view unless the reader widens it to everything. A query combines words in the texts of objects with
attribute values (named as in the front matter); the index works on the objects, not on files. Hits appear as a list (name, type, matching passage), each a
link to its node; the address keeps the query (`&q=`), so a search can be shared. The details follow
the kernel's search interface; see [architecture](../architecture.md#search-planned-for-012).

## Stable addresses for links

Other parts link here with `<instance>/#p=wiki/main&a=_id&n=o:<uuid>` (per object, survives
renaming and moving) or with `#p=wiki/main&a=<aspect>&n=<node>` (per place in a view). Code uses
`pageHref("wiki", "main", { a: "_id", n: "o:" + id })` from `@i3cm/ui`. An address with `a=_id`
shows the object in the view `_id`.

## Choosing a view

Without `a` and `n` the page offers the views of the tenant as `GET /v1/aspects` lists them; the
built-in views `_id` and `_type` come last. The list is not filtered by what the reader may read: a
view the reader cannot read opens as "not found". The last view chosen is opened first if it is
still in the list, otherwise the first view of a module.

The root of a view is its start page. If the root has a child named `_index`, it is rendered as the
start page, with the other children below.

The browser remembers two conveniences per tenant and account: whether the object view is open, and
the last view chosen. Nothing else is stored, never names, titles or content. Without browser storage
the page works the same, only without memory
([decision 0009](../decisions/0009-two-browser-settings.md)).

## Loading a node

1. Get the node (`GET /v1/aspects/{a}/node`): display name, file name, type, id, and whether it is
   a file.
2. For a node that is a file, offer the file (see [Files](#files)).
3. Otherwise get its Markdown view: `GET /v1/aspects/{a}/index?node=<n>&name=<name>`. The name is
   always sent; without it the kernel derives a name from the display name, which differs when names
   collide.
4. Split front matter and body with the frame's `parseView`.
5. Show the object view if there is front matter, the rendered body, and the children if there are
   any.
6. Show breadcrumbs from `GET /v1/aspects/{a}/path`.

The view is fetched each time a node is opened. Type descriptions (which hold no object data) are
kept in memory while the page is open and dropped when the reader signs out; the contents of folders
walked to resolve links are kept only while the page shows the same node
([decision 0010](../decisions/0010-bounded-lists-little-caching.md)).

## The view file

What the module receives is exactly what an agent reads as `<name>.md` in the file system:

```
---
_id: "6f1c…"
_type: ["mail:Message"]
_room: "0b9e…"
_version: 42
subject: "Offer for the spring fair"
---
# Offer for the spring fair

## attachments

- [[Offer for the spring fair/attachments/offer.pdf|offer.pdf]]
```

- The front matter is `key: <JSON value>` per line. It is not general YAML.
- The root, groups, folders and plain files have no front matter.
- Links in the body start with the node's own name: they are relative to the parent folder. Links
  outside the view use `/_id/<uuid>`.
- Lists in a view are cut at 1,000 entries by the kernel.

## Object view

The frame's object view component (`<base-object-view>`) first shows only its top line (name,
types, room, version); the reader opens it for the rest:

| Item | Source | Shown as |
|---|---|---|
| name | the node's display name | heading of the line; the first 8 characters of the id if there is none |
| types | `_type` | chips with the type icon and the type name as text; all types of an object with several |
| id | `_id` | short id with a copy button; `/_id/<uuid>` is the lasting address |
| room | `_room`, name from `GET /v1/rooms/{id}/path` (last element) | the room's name. The kernel returns an empty name for a room the reader may not read; then the first 8 characters of the id appear. |
| version | `_version` | the version number as a button; opens the version list |
| attributes | other keys | a table; labels and order from `GET /v1/types/{t}`, otherwise the key. Values by kind: text, localised number, localised date, yes/no, list, nested object |
| system | other keys starting with `_` | a group, collapsed |
| lines that do not parse | — | the raw line with the notice "line not readable", never dropped silently |

Once the kernel offers a standard view per type (planned for 0.12, see [State](../README.md#state)),
the top line is built from it: one line per type that has one, with that type's icon and label; opened,
it shows the description and links to the type's most important views, then the attributes.

Type descriptions are requested in parallel, once per type. If one cannot be read, the attribute
names are shown instead; the page never stops for it.

## Body

The body is rendered by the frame's `renderMarkdown`. Headings get anchors; with more than three
headings a table of contents appears next to the body (above it, collapsible, on narrow screens). A
button "Source" shows the whole view file as plain text, exactly as the file system shows it.

### Links

| Link in the body | Kind | Opens |
|---|---|---|
| `[[path|label]]`, `[[path]]` | node | the node at that path, relative to the parent folder: the first segment (the node's own name) is cut, the rest is walked through the children |
| `[text](relative/path.md)` | node | relative to the file's folder; a trailing `.md` is cut, then as above |
| `[[/_id/<uuid>]]`, `[text](/_id/<uuid>)` | node | the object in the current view if `locate` finds it there, otherwise in the view `_id` |
| `[[Name]]` without a path that matches no path | name | not resolvable yet; shown dotted with the hint "reference to a name" |
| `https://…`, `mailto:` | external | a new tab, with `rel="noopener noreferrer"` and an "external" icon |
| a node that is a file | file | see [Files](#files) |
| anything else (`javascript:` and the like) | — | the link is removed, its text stays |

**Path rules.** Segments are split at `/` and percent-decoded; `.` is skipped and `..` goes up one
level (above the root the link leads nowhere). A `#anchor` jumps to the heading with that anchor
after loading. Names are compared exactly as the file system shows them (NFC, case-sensitive,
including a suffix such as `~2` for colliding names). A path through a file leads nowhere.

**When links are resolved.** The first 50 node links of a page are resolved while it is rendered;
the others when they are followed, and they look neutral until then. A link that leads nowhere is
shown struck through with the "warning" signal and the text "not found"; one found out on the click
is marked the same way and the error bar says "target not found". A target the reader may not read
looks the same, because the server answers both alike.

Wiki links are recognised as a Markdown extension, so `[[…]]` inside code is left alone.

**Later (open question):** links by name only are meant to be resolved by the kernel once it offers
a resolver; until then they are shown dotted with the hint "reference to a name, not yet
resolvable". How several matches are handled is not decided. Why links are resolved this way:
[decision 0008](../decisions/0008-bounded-link-resolution.md).

### Files

A link to a file never navigates to the file. The frame renders it as a link that reports the click
(`link-open`); the page fetches the file through the API and offers it as a download under its name.
Text and Markdown files can be previewed: text as plain text, Markdown through the same renderer.

Images of the same origin are fetched by script and shown as `<img>` with their alternative text
(or the file name). External images are blocked by the frame's content security policy and appear as
an external link.

## Safety

Wiki text is written by agents and people who write to the wiki, and read by people who may hold
more rights, in their own origin. The page therefore renders under fixed rules, which are part of the
frame's Markdown functions and covered by their tests:

1. A fixed sanitizer configuration. Allowed elements: `p, br, hr, h1–h6, strong, em, del, code, pre,
   blockquote, ul, ol, li, table, thead, tbody, tr, th, td, a, img, span`. Allowed attributes:
   `href, title, alt, src` (same origin and `blob:` only), `aria-*`, and the renderer's own data
   attributes. No `style`, no foreign `class` or `id`, no forms, buttons, frames, embedded objects,
   SVG or MathML, no event attributes. Raw HTML in the Markdown is shown as text.
2. Allowed URL schemes: `https:`, `mailto:`, `#…`, relative paths, and `blob:` for images.
   `javascript:`, `data:` and `vbscript:` are removed.
3. Files are never opened as a page in the reader's origin. As a second line of defence the kernel
   is to serve files with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`
   (approved, not yet in a kernel release; see [open questions](../README.md#open-questions)).
4. A corpus of known injections (script tags, event attributes, `javascript:`, `data:` and
   `vbscript:` links, SVG with script, frames, forms, nested raw HTML, entities that decode to
   `javascript:`, `[[…]]` inside code) must not run code or produce a forbidden element.

## Children

A node with children lists them below the body, as a list: each child is a link with its name and its
type as text (the type icon is decorative). The list pages through the children with the frame's
`fetchAll` (1,000 per page, at most 5 pages); when it stops at its limit it says "shortened, further
entries not shown".

## Versions

- Clicking the version opens the frame's version list (`base-version-history`) in its selection mode.
  It shows account, time and kind as the server returns them, parts the reader may not see as "not
  visible", and at most 1,000 versions at a time, saying when further versions exist.
- Choosing a version (event `version-open`) sets `&v=`. The page then asks for the view at that
  version (`index?…&at=<version>`) and checks the `_version` in the answer:
  - if it is the chosen version, the page shows that state completely, front matter and body;
  - if the kernel returned the current state instead, the object view shows the attributes of the
    chosen version (`GET /v1/objects/{id}?at=<version>`) and the body stays current.
- A band at the top says: "State of <time>, version <n> — links lead to the current target — back to
  the current version", and "body current" in the second case.

**Later:** frozen states and states that arrive through git appear in the same list.

## Errors

| Case | Shown |
|---|---|
| signed out (401) | error bar "signed out", with the frame's way to sign in |
| node or view not found (404), or not allowed (403) | "not found" in the page; breadcrumbs stay. Never "forbidden". |
| version not found or not visible | band "this version is not visible"; the object view shows the current state |
| too many requests (429) | error bar "too many requests, try again in a moment" and "load again" |
| other server error | error bar with the server's `hint`, otherwise "server error", and "load again" |
| no connection | error bar "no connection" and "load again" |
| address not valid | the choice of views with "address not valid" |
| change of language | the page loads again; addresses with `n=` stay valid, generated names may change |

The page never stays empty without a message and never uses a dialog box.

## Keyboard and screen readers

- Everything is reachable with the keyboard, in the order it appears. The object view is a
  disclosure button with `aria-expanded` and `aria-controls` and works with Enter and Space; its state
  is announced ("object view, collapsed").
- After a step to another node, the focus moves to the node's heading. Breadcrumbs are a `nav` with a
  label; the last entry carries `aria-current="page"`.
- A link that leads nowhere carries the text "not found" and `aria-disabled`, not only a tooltip.
  External links say "opens in a new tab" in the same way.
- The error bar is announced (`role="alert"`), the version band is a status (`role="status"`).
  Neither takes the focus away.
- Icons next to text are decorative (`aria-hidden`). Colour is never the only carrier of
  information, in the light and in the dark theme.

## Colours

Only the frame's colour variables (`--i3cm-*`; until the frame provides them, Fluent tokens with
fallback values), never fixed colour values. The styles of rendered Markdown come from the frame; the module styles only its own layout
(band, breadcrumbs, children). Light and dark follow `theme` and the event `i3cm-theme`.

## Texts and tests

- All texts are in `i3cm/i18n/{de,en}.ftl`: `wiki-title` and every message above, in both files.
- Whatever a message points to is a link to exactly that target: "back to the current version",
  "choose a view", "sign in", the room in the object view when it is readable. A message may also
  name the usual way there, but never only describes it.
- Logic without DOM (address, object view input, link paths, error mapping, void answers) is tested
  with Node's test runner in `test/ui/`. Static checks in `test/static/` make sure the template holds
  only the component, there is no fixed colour, no dialog box and no other HTML assignment. Rendering
  and sanitizing are tested where they live, in the frame, and again in the browser tests of the
  module against a corpus of injections.
