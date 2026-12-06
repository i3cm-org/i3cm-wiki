# The wiki page

This page describes what the page `wiki/main` shows and how it behaves: address, loading, object
view, body, links, children, versions, safety and errors. The frame, its building blocks and the
rules for module pages are described in the kernel's
[browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md).

## Page and component

- `i3cm/ui/wiki.html` holds `<template data-page="wiki">` with `<wiki-viewer></wiki-viewer>` and
  nothing else. A template without `data-name` is the page `main` on the level `work`.
- `<wiki-viewer>` is a `WikiViewer extends I3cmElement` from `@i3cm/ui`. It imports only `@i3cm/ui`
  and files of this module. The module area carries `data-module="wiki"`.

## Address

```
#p=wiki/main&a=<aspect>&n=<node>[&v=<version>]
```

- `a` and `n` name the node, as everywhere in the frame. `_id` with `o:<uuid>` reaches any object.
- `v` selects an older version (see [Versions](#versions)).
- Without `a` and `n` the page offers the views the reader can read and opens the root of the last
  one chosen.
- Every step changes the hash, so addresses can be shared and the browser's back button works.
- The browser remembers two conveniences per reader: whether the object view is open, and the last
  view chosen. Nothing else is stored. Without browser storage the page works the same.

## Loading a node

1. Get the node (`GET /v1/aspects/{a}/node`) and take its file name.
2. Get its Markdown view: `GET /v1/aspects/{a}/index?node=<n>&name=<name>`. The name is always sent;
   without it the kernel derives a name from the display name, which differs when names collide.
3. Split front matter and body with the frame's parser.
4. Show the object view if there is front matter, the rendered body, and the children if there are
   any.
5. Show breadcrumbs from `GET /v1/aspects/{a}/path`.

The view is fetched each time a node is opened; nothing is cached across nodes.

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

The frame's object view component shows, collapsed to one line at first (types, name, room,
version):

| Front matter | Shown as |
|---|---|
| `_type` | type chips with their icons; all types of an object with several |
| `_id` | short id with a copy button; `/_id/<uuid>` is the lasting address |
| `_room` | the room's name, from `GET /v1/rooms/{id}/path` (last element). The kernel returns an empty name for a room the reader may not read; then the first 8 characters of the id appear. |
| `_version` | the version number; opens the version list |
| other keys | a table of attributes; labels and order from `GET /v1/types/{t}`, otherwise the key. Values by JSON kind: text, number, localised date, yes/no, list, nested object |
| other keys starting with `_` | a group "System", collapsed |
| a line that does not parse | the raw line with a notice, never dropped silently |

## Body

The body is rendered by the frame's `markdown` functions. A button "Source" shows the whole view
file as plain text, exactly as the file system shows it.

### Links

| Link in the body | Opens |
|---|---|
| `[[path|label]]`, `[[path]]` | the node at that path: the first segment (the node's own name) is cut, the rest is walked through the node's children, paging past 1,000 |
| `[[/_id/<uuid>]]` | the object in the view `_id`; breadcrumbs from `locate` in the current view |
| `[text](relative/path.md)` | relative to the file's folder; `.md` is cut, then as above |
| `https://…`, `mailto:` | a new tab, with `rel="noopener noreferrer"` and an "external" icon |
| a link to a file of the node | the file is fetched by script and offered as a download; text and Markdown can be previewed. It is never opened as a page. |
| an image `![](file)` | an `<img>` from the same origin. External images are blocked by the frame's content security policy and appear as a link. |

Wiki links are recognised as a Markdown extension, so `[[…]]` inside code is left alone.

A link that leads nowhere is shown struck through, with the "warning" signal icon and the hint "not
found". A target the reader may not read looks the same, because the server answers both alike.

**Later:** links by name only (`[[Name]]`) resolve through the kernel, first within the session,
then globally; several matches offer a choice.

## Safety

Wiki text is written by agents and by members of a session and read by people who may hold more
rights, in their own origin. The page therefore renders under fixed rules, which are part of the
frame's `markdown` functions and covered by their tests:

1. A fixed sanitizer configuration: text markup, headings, lists, tables, code, quotes, links and
   images only. No `style`, no foreign `class`, no `form`, `input`, `iframe`, `object`, `embed`,
   `svg` or `math`. Raw HTML in the Markdown is shown as text.
2. Allowed URL schemes: `https:`, `mailto:`, `#` and relative paths. `javascript:`, `data:` and
   `vbscript:` are removed.
3. Files are never opened as a page in the reader's origin; the kernel additionally serves them with
   `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
4. A test corpus of known script injections (script tags, event attributes, `javascript:` links, SVG
   with script, nested raw HTML) must not run code.

## Children

A node with children lists them below the body: type icon and name, each a link. The list pages
through the children with the frame's `fetching` functions; when it stops at its limit it says
"shortened, further entries not shown".

## Versions

- Clicking the version opens the version list (`GET /v1/objects/{id}/versions`) with account, time
  and kind as the server returns them. Parts the reader may not see appear as "not visible".
- Choosing a version sets `&v=`. The object view then shows the attributes of that state
  (`GET /v1/objects/{id}?at=<version>`).
- A band at the top says: "State of <time>, version <n> — body current — back to the current
  version". Links from an older state lead to the current target.

**Later:** the body of the older state, as soon as the kernel serves the view at a version; the band
then drops "body current". Frozen states and states that arrive through git appear in the same list.

## Errors

| Case | Shown |
|---|---|
| session expired (401) | error bar "signed out", with the frame's way to sign in |
| node or view not found (404) | "not found" in the page; breadcrumbs stay |
| other server error | error bar with the server's `hint` |
| no connection | error bar "no connection" and a button "load again" |

The page never stays empty without a message and never uses a dialog box.

## Colours

Only the frame's colour variables (`--i3cm-*`, with Fluent tokens as fallback), never fixed colour
values. The styles of rendered Markdown come from the frame; the module styles only its own layout
(band, breadcrumbs, children). Light and dark follow `theme` and the event `i3cm-theme`. Signals
always carry an icon, never colour alone.

## Texts and tests

- All texts are in `i3cm/i18n/{de,en}.ftl` (`wiki-title` and the messages above).
- Logic without DOM (address, object view model, error mapping) is tested with Node's test runner in
  `test/ui/`. Rendering and sanitizing are tested where they live, in the frame.
