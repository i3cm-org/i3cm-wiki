# The wiki page

This page describes what the wiki page shows and how it behaves: address, loading, object view,
body, Markdown files, links, children, versions, safety, errors and keyboard use. It describes
version 0.3 and marks as **planned** what waits for a
delivery of the frame or the kernel. "The frame of kernel 0.12" means the frame that comes with
kernel 0.12 or later, which exports its Markdown renderer to modules; an older frame does not. The frame (the
browser interface of the kernel) and the rules for module pages are
described in the kernel's
[browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md). What the
page needs from kernel and frame is listed under [Requires](../README.md#requires); what it does
itself until the frame delivers more is recorded in
[decision 0011](../decisions/0011-first-increment-with-fallbacks.md).

## Page and component

- [`i3cm/ui/wiki.html`](../../i3cm/ui/wiki.html) holds `<template data-page="wiki">` with
  `<wiki-viewer></wiki-viewer>` and nothing else: no script, no inline style, no event attribute.
  The template has no `data-name`; with a frame that knows named pages it is the page `wiki/main`,
  with an earlier frame the page `wiki`.
- `<wiki-viewer>` is the class `WikiViewer extends I3cmElement` in
  [`i3cm/ui/wiki.ts`](../../i3cm/ui/wiki.ts). It imports only
[`@i3cm/ui`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
  and files of this module.
  The module area carries `data-module="wiki"`.
- The logic without DOM lives in files of its own:
  [`address.ts`](../../i3cm/ui/address.ts) (reading and writing the address),
  [`frontmatter.ts`](../../i3cm/ui/frontmatter.ts) (splitting the view file, older versions),
  [`links.ts`](../../i3cm/ui/links.ts) (link targets and walking a path),
  [`object-view-model.ts`](../../i3cm/ui/object-view-model.ts) (what the object view shows),
  [`errors.ts`](../../i3cm/ui/errors.ts) (what a failed request shows) and
  [`settings.ts`](../../i3cm/ui/settings.ts) (the two browser settings).
- [`content.ts`](../../i3cm/ui/content.ts) builds the content of one node: heading, bands, object view,
  body, Markdown files, links and downloads. `wiki.ts` keeps the address, loading, the choice of views, the
  breadcrumbs, the list of children and the search; it hands over each node and puts the result in its place.
- All requests to the views (`/v1/aspects…`) stand in [`reads.ts`](../../i3cm/ui/reads.ts), one function
  per route; it builds path, parameters and body and keeps nothing.
- The component builds its DOM with `el()` and `textContent`, or takes the fragment the frame's
  Markdown renderer returns; it never assigns other HTML and never opens a dialog box.

## Address

```
#p=<page>[&a=<aspect>][&n=<node>][&v=<version>][&q=<query>][&all=1]
```

- `<page>` is the key the frame shows the page under: `wiki/main` with named pages, `wiki` before.
- `a` and `n` name the node, as everywhere in the frame. `a` without `n` is the root of the view.
  `_id` with `o:<uuid>` reaches any object. `v` selects an older version and must be a positive
  whole number (see [Versions](#versions)). `q` holds the words of a
  [search](#search), with or without `a`; `a`, `n` and `v` then name the node shown when the search
  ends. `all=1` counts only beside `q` and searches all types. A `q` of blanks and any other `all`
  are ignored.
- **Written form.** The page writes values encoded as `encodeURIComponent` does, but leaves `/` and
  `:` as they are: `#p=wiki/main&a=_id&n=o:<uuid>`. That holds for every address it writes,
  including the `href` of its links. It reads both forms, with `/` and `:` encoded or not.
- **The page keeps its address itself**
  ([decision 0012](../decisions/0012-the-page-keeps-its-own-address.md)). It reads `location.hash`
  when the module file loads, on every `popstate`, on every `hashchange` (a listener on `window` in
  the capture phase, so that it runs before the frame's) and when the component is built. An
  address read before the frame rebuilt the page wins over what the frame left in the address bar:
  if the frame shortened it meanwhile, the page writes it back with `history.replaceState`.
- **A step** to another node, view or version is one `history.pushState` with the new address,
  followed by loading: one history entry per step and no `hashchange`, so the frame does not rebuild
  the page and removes no parameter. A step to the address already shown writes nothing and loads
  nothing, unless hits are shown; "Load again" loads without writing the address.
- Apart from that, `history.replaceState` is used when the page started without a usable address and
  chose a view itself (it then writes that view's address), and while a [search](#search) goes on or
  ends. `replaceState` is never a step.
- A link elsewhere to an address of this page (same tab, module file already loaded) changes the
  hash; the page sees the change and loads the node named.
- An address that is not valid (a version that is not a positive whole number, `n` or `v` without
  `a`, or a node the kernel rejects as malformed) opens a view with the notice "The address is not
  valid; the page opens a view instead."
- A newer step makes the answers to older steps void: only the latest step changes the page.

**With the frame of kernel 0.12** an address opened as a link or typed in stays as given, and every
change of the hash builds the page anew. Since kernel 0.12.7 a page opened for a node gets the node
as `context`; version 0.3 does not use it and reads the address itself, as described.

**With an older frame** that rewrites the address before the module file is loaded, an address
opened from outside (new tab, bookmark) can lose parameters. Within the page no parameter is lost.

**Delivered in the frame of kernel 0.12.7, not yet used by the page.** A node context for pages
([addressing a
page](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)),
for a view of any module the reader can read. Version 0.3 still reads the address itself.

**Wished of the frame.** That the frame sends a `context-change` event instead of rebuilding the page. The page already listens
for that event, should the frame send it; reading the address ahead of the frame is then no longer
needed ([decision 0017](../decisions/0017-no-page-flag-for-other-views.md)).

## Search

The field stands above the page, next to the choice of a view. It searches everything the reader may
read, whatever view is shown ([decision 0021](../decisions/0021-one-search-over-everything.md)).

- **Asking.** Typing searches from three characters on, 150 ms after the last key; the last word also
  matches as the start of a word. Enter searches at once, from one character on. The words go to the
  kernel as typed: `invoice may`, `"exact phrase"`, `-without`, `a or b`.
- **Hits** stand in place of the node, best first: icon, name and type from the object's default view,
  and the passage with the matches marked. A hit leads to its node in the view shown if it is there,
  else to its lasting address. `locate` also answers for an object the view does not show, with a chain
  of only the object itself. The page takes such a chain only for an object of the view's entry type or
  of a type below it (`GET /v1/types`, asked only in doubt and once per view); when that cannot be told,
  the lasting address stays. For a link by id only the type named in the chain is known, so an object
  of several types may open at its lasting address although the view holds it. "More hits" adds the
  next 20; an object listed already is not listed again.
- **Count and notes.** A line above the hits gives their number. Notes say when the index is still
  being built or a language setting is missing, so that few hits do not read as "nothing there".
- **Types without a default view** are not searched at first. When nothing is found, the page says so
  and offers "Search all types".
- **The end.** An empty field, Escape, a hit, a breadcrumb or another view ends the search. After an
  empty field or Escape the node is back; it is loaded only if that has not happened yet, for
  example because the page began with the search.
- **Address and history.** The address carries the words (`&q=`) and, for all types, `&all=1`, so a
  search can be shared. A search makes one entry in the history, however much is typed: Back from the
  hits returns to the node, Back from an opened hit returns to the hits.
- **Keyboard and screen readers.** The form is a `search` landmark, the count a status that is
  announced, an error an alert. An answer never moves the focus; after "More hits" it goes to the first
  new hit. The first Escape empties the field, a second one leaves it. The page takes no key of its
  own outside the field.

An error stands in place of the hits, the words stay in the field:

| Case | Shown |
|---|---|
| the words are refused (400) | the server's description and hint; the reader changes the words |
| the marker of the next page no longer fits (400 `search.bad_cursor`) | the same below the hits, with "Search again" from the first page |
| a kernel without a search (404 `request.unknown_path`) | "This server has no search." |
| not allowed (403, other 404) | "You may not search here." |
| not available (503), too many requests (429), other server error, no connection | a message and "Search again" |
| the next page fails | the hits stay, the message below them, and "More hits" for another try |

## Stable addresses for links

Other parts link here with `<instance>/#p=wiki/main&a=_id&n=o:<uuid>` (per object, survives renaming
and moving) or with `#p=wiki/main&a=<aspect>&n=<node>` (per place in a view); see
[linking to the wiki](../README.md#linking-to-the-wiki). An address with `a=_id` shows the object in
the view `_id`. Code of other modules builds the address with the frame's
[`pageHref`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser):
`pageHref("wiki", "main", { a: "_id", n: "o:" + id })`. It writes `:` encoded (`o%3A<id>`); the page
reads both spellings. The page itself uses `objectAddress(page, id)` from
[`address.ts`](../../i3cm/ui/address.ts), for example for the id in the object view; the module
exports nothing to other modules.

## Views and start

- A selection list "View" above the page offers the views of the tenant as `GET /v1/aspects` lists
  them; the built-in views (`_id`, `_type`) come last. The list is not filtered by what the reader
  may read: a view the reader cannot read opens as "Not found."
- Without `a` the page opens a view straight away: the last view chosen if it is still in the list,
  otherwise the first view of a module, otherwise the first view. If there is none it says "There is
  no view you could open."
- The root of a view is its start page. If the root has a child node (not a file) named `_index`,
  that node's view file is rendered as the start page, with the other children below. The rule holds
  only at the root; deeper down `_index` is a child like any other.

The browser remembers two conveniences per tenant and account (taken from `GET /v1/me`): whether the
object view is open, and the last view chosen in the list. Nothing else is stored, never names,
titles or content. Without browser storage the page works the same, only without memory
([decision 0009](../decisions/0009-two-browser-settings.md)).

## Loading a node

1. Get the node's entry: `GET /v1/aspects/{a}/entry?node=<n>[&name=<name>]`. It answers for the
   root, groups, folders and objects alike with display name, name, type and, for an object, its id.
   `name` is sent when the page has met the node in a list of children and knows its
   [name in paths](#names-in-paths); it is not sent when the node comes from the address alone.
2. Breadcrumbs are requested alongside: `GET /v1/aspects/{a}/path?node=<n>`.
3. Only an object has a view file. For an entry with an id the page gets
   `GET /v1/aspects/{a}/index?node=<n>&name=<name>[&at=<version>]`, with the node's name in paths,
   so
   that names that collide resolve as in the file system. For the root, groups and folders the page
   does not ask for a view file: they show their heading and their children
   ([decision 0019](../decisions/0019-only-objects-have-a-page.md)).
4. The children are requested in parallel with the view file (see [Children](#children)).
5. [`frontmatter.ts`](../../i3cm/ui/frontmatter.ts) splits the view file into front matter and body.
6. Shown are: the heading, the [object view](#object-view) if there is front matter, the
   [body](#body), the node's [Markdown files](#markdown-files-of-a-node), and the
   [children](#children).

**The text does not wait for the children.** An object with a view file appears as soon as that and the object
view are there: heading, bands, object view and body, and the focus goes to the heading. Below stands "Loading
contents …" until the children are there; then the Markdown files and the list take its place. Nothing above
moves, and neither does the focus. Links that lead through the node use the same request for its children. The
root, groups, folders and an object without a view file appear together with their children, which are their
content.

If the kernel answers 404 for the view file of an object whose entry was just there, the page shows
the children alone. A node with neither page nor children says "This node has no page and no
children."

**A part that fails leaves the rest**
([decision 0020](../decisions/0020-a-part-that-fails-leaves-the-rest.md)). The entry and the view
file decide whether the node can be shown at all; see [Errors](#errors). If the breadcrumbs, the
children or one of the node's Markdown files cannot be loaded, the page shows everything else and,
in the place of the missing part, "not loaded" with a button "Load again". A room the reader may not
read shows the first 8 characters of its id; if the request for the room's name fails for any other
reason, "not loaded" stands in its place.

**What is kept in memory** ([decision 0016](../decisions/0016-caches-bound-to-the-sign-in.md)). The
view file is fetched each time a node is opened. The list of views, type descriptions, the keys for
the browser settings and the names in paths of listed nodes are kept while the page is open, bound
to
the sign-in: when the frame hands the component another `api` (another sign-in), or a request
answers 401, all of it is dropped. The children of folders walked to resolve links are kept only
while the page shows the same node.

## The view file

What the module receives is exactly what an agent reads as `<name>.md` in the file system
([decision 0001](../decisions/0001-show-the-kernels-view-file.md)):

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

- The front matter is `key: <JSON value>` per line. It is not general YAML. The module parses it
  itself, one `JSON.parse` per line; a line that does not parse is kept as it is.
- Links in the body start with the node's own name: they are relative to the parent folder. Links
  outside the view use `/_id/<uuid>`.
- The kernel puts the display name, the description and lists of references into the body. The main
  text of an object is not part of the view file today; texts of an object are files in its folder,
  which is why the page shows the node's [Markdown files](#markdown-files-of-a-node).

## Object view

The page builds the object view itself, from the model that
[`object-view-model.ts`](../../i3cm/ui/object-view-model.ts) prepares. First only its top line
shows; the reader opens it for the rest, and the browser remembers the choice.

The top line holds two controls side by side, never one inside the other:

- the **toggle**, a button with `aria-expanded` and `aria-controls` that carries the
  [default views](#default-views) or else the name, the types without one, the room, the version number, "frozen" for a frozen object and its state as
  text ("object view, folded" or "object view, open");
- the button **"Versions"** (only for an object that has a version, and not [below a frozen
  object](#versions)), which stays visible and usable
  while the object view is closed. The version list opens in an area of its own below the line.

| Item | Source | Shown as |
|---|---|---|
| name | the entry's display name | first in the top line when no type has a default view; the first 8 characters of the id if there is none |
| types | `_type` | one chip per type with the type name as text; all types of an object with several |
| room | `_room`, name from `GET /v1/rooms/{id}/path` (last element) | the room's name. The kernel returns an empty name for a room the reader may not read; then the first 8 characters of the id appear, with no further hint; the same for a request answered 403 or 404. Any other failure shows "not loaded". |
| version | `_version` | the number in the top line; the button "Versions" next to the toggle |
| frozen | `frozen` from `GET /v1/objects/{id}`, asked next to the default views | "frozen" in the top line; nothing when it is not frozen, when the request fails, for an earlier version, or below a frozen object |
| id | `_id` | opened: the id as a link to the object's lasting address (the view `_id`, see [stable addresses](#stable-addresses-for-links)), with a "Copy" button and the link ["Open object"](#open-object) |
| attributes | other keys not starting with `_` | opened: a table name/value, in the order of the type descriptions (first type first), then alphabetically. Values by kind: text, localised number, localised date or time (when the type description marks the attribute as one), yes/no, list separated by commas, nested object indented |
| system values | keys starting with `_` | opened: a group, collapsed |
| lines that do not parse | — | opened: the raw line under "Line not readable:", never dropped silently |

Type descriptions (`GET /v1/types/{t}`) are requested in parallel, once per type and sign-in. They
give the order and the kind of the attributes; the kernel describes no labels, so an attribute is
labelled with its name. If a description cannot be read, the attributes appear alphabetically and
dates as text; the page never stops for it.

### Open object

"Open object" next to the id leads out of the wiki to the object in the application. Its address is that of
the frame's [`objectHref`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser),
which stays valid across kernel versions. It is a plain link: the page catches no click on it. For an
earlier version it leads to the object of today, like the id. It is missing below a frozen object, for an
id that is none, and with a frame that does not export the function.

### Default views

A type can describe how its objects are shown. The page asks for these default views
(`GET /v1/objects/{id}/default-views`) together with the type descriptions and shows them as the
kernel gives them, in its order
([decision 0022](../decisions/0022-default-views-as-the-kernel-gives-them.md)):

- **Top line:** one line per default view with its [icon](#safety), its name and its type; then one
  chip per type without a default view, the room and the version.
- **Opened**, before the id: per default view the description, rendered by the frame's
  `renderDescription` (no links, no images); its fields as a list of label and value, text only; and
  under "Open in the application" links to the views it names. These links leave the wiki page for the
  application.

An object without default views, a request that fails and an older version (the kernel describes only
the current state) show the line with name and types, without a message: it shows the same object.

**Planned or wished.**

- Wished of the frame: an object view component that replaces the page's own; the model stays.
- Type icons in the chips and in the list of children, and references in the front matter shown as links once the kernel puts
  them there. Today references are sections of the body and appear there as links.

## Body

- **With the frame of kernel 0.12**, which exports
[`renderMarkdown`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#code-of-a-module-in-the-browser)
  through `@i3cm/ui`, the body is
  rendered by it (`renderMarkdown(body, { wiki: true, t })`), under the frame's rules (see
  [Safety](#safety)), and its links can be followed.
- **With an older frame without that export**, the body is shown as plain text in a `<pre>`; links
  in it cannot be followed, and the reader moves through the children and the breadcrumbs. The page
  detects the export when it runs, so the same module works with both
  ([decision 0011](../decisions/0011-first-increment-with-fallbacks.md)).
- **If the renderer throws** (for example because no sanitizer is available where it runs), the
  text is shown as plain text as well. Unchecked HTML never enters the page.
- A button "Source" shows the whole view file as plain text, exactly as the file system shows it.
- **Images** appear as their alternative text for now (without one, as the file name from the
  target): the page replaces every `img` in the renderer's result by text before it enters the page.
  Showing the image itself is planned
  ([decision 0014](../decisions/0014-images-as-alternative-text.md)).
- **Wished of the frame:** heading anchors and a table of contents (next to the body with more than
  three
  headings; above it and collapsible on narrow screens). Both need a heading extension in the
  frame's renderer.

## Markdown files of a node

Texts of an object are files in its folder. The page shows them below the body
([decision 0013](../decisions/0013-markdown-files-below-the-body.md)):

- **Which:** every file among the children of the node shown whose name in paths ends in `.md`
  (upper or lower case), in the order of the list of children. Only the children that were loaded
  count; what lies beyond a shortened list does not appear. This holds for every node with children,
  folders and the root included.
- **The first file** stands open below the body, under its name as a heading, and is loaded with the
  node.
- **Further files** stand below it folded, each under its name, and are fetched when first opened,
  then not again.
- **Fetching:** through the frame's `api` from `GET /v1/aspects/{a}/file?node=<holding
  node>&name=<name>`,
  as text, never as navigation. The file name decides, not the media type of the answer: the text
  always goes through the same renderer and rules as the body (or is shown as plain text, like the
  body, when the frame exports no renderer or the renderer throws).
- **Shown** like the body, with the same rules for links and images. Relative links of such a file
  start at the node that holds it (the file lies in that node's folder), not at the parent folder as
  for the body.
- **Size:** a text of more than 1 MiB is not shown; in its place stand "too large to show here" and
  a "Download" button. The page decides by the size the list of children states, and again by the
  size of the text it received. The limit is provisional.
- **Failure:** "not loaded" with "Load again" in the place of the file; the button fetches only this
  file. An answer that arrives after the reader has moved on is dropped.
- The files also appear in the list of children like every file, as downloads.

## Links

Links can be followed where the body is rendered. The frame's renderer hands node targets over as
`<a href="#link:<target>">`; the page catches clicks on them at one place and resolves the targets
itself ([`links.ts`](../../i3cm/ui/links.ts)).

| Link in the text | Kind | Opens |
|---|---|---|
| `[[path|label]]`, `[[path]]` | node | the node at that path, relative to the parent folder; a first segment that is the node's own name starts at the node itself |
| `[text](relative/path.md)` | node | as above; a trailing `.md` is cut. If there is no node of that name, a Markdown file of the full name is the target (a file, see below) |
| a path with a leading `/` | node | from the root of the view |
| `[[/_id/<uuid>]]`, `[text](/_id/<uuid>)` | node | the object in the current view if `POST /v1/aspects/{a}/locate` finds it there, otherwise in the view `_id` |
| `[[Name]]`, a single name that matches no path | name | not resolvable yet; shown dotted with the hint "Reference to a name, not resolvable yet" |
| `https://…` | external | a new tab, with `rel="noopener noreferrer"` (set by the frame's renderer) |
| `mailto:` | external | stays a link (frame's renderer) |
| a path that ends on a file | file | a download, see [Files](#files) |
| anything else (`javascript:`, `data:`, `http:`, a plain `#fragment`, addresses of the API and the like) | — | the frame's renderer shows it as text with a note, not as a link |

**Path rules.** Segments are split at `/`; `.` is skipped and `..` goes up one level (above the
start the link leads nowhere). A `#anchor` is cut off; jumping to it after loading is planned, until
then the link leads to the node. Names are compared exactly as the file system shows them (NFC,
case-sensitive, including spaces and a suffix such as ` ~2` for colliding names). A path through a
file leads nowhere. A target that cannot be read off the link because the name contains `|` or `]`
is a link that leads nowhere; the page does not guess.

### Names in paths

When an entry carries `pathName`, the kernel's name of a node in paths with collisions resolved as
in the file system (for example `Plan ~2`), that is its name in paths and only that counts. Without
`pathName` a child matches by its `name` or its `fallbackName`. The same order holds wherever the
page sends a name to the kernel. The kernel delivers the field since 0.12.2
([changelog](https://github.com/i3cm-org/i3cm-base/blob/main/CHANGELOG.md)); with an older kernel
the fallback applies
([decision 0018](../decisions/0018-names-in-paths-from-the-kernel.md)).

### When links are resolved

- Links are resolved in advance per rendered text: at most the first 50 node links of the body, and
  at most the first 50 of each Markdown file when it has been loaded. They are resolved segment by
  segment through the children, each folder requested once while the node is shown. The others are
  resolved when they are followed and look
  neutral until then
  ([decision 0008](../decisions/0008-bounded-link-resolution.md)).
- A link to `/_id/<uuid>` has the object's [lasting address](#stable-addresses-for-links) as `href` from the
  start, without a request. A plain click looks for the object in the view shown first.
- A resolved node link gets the address of its target as `href`, so "open in a new tab", the middle
  mouse button and "copy address" reach the node. A plain click is a step within the page.
- **What cannot be told is not dead.** Links of the body begin in the folder above the node, which the page
  knows from the breadcrumbs. If these could not be loaded, such links are not resolved in advance and stay
  neutral; a click asks for the breadcrumbs again. Links from the root of the view, links that begin with the
  node's own name and links in its Markdown files do not need them. A link whose way leads through a folder
  that fails for another reason than 403 or 404 stays neutral too, and a click asks again. If the request fails
  on the click too, the error bar says "The target cannot be determined right now." and the link stays.
- **A link that leads nowhere is no link any more**
  ([decision 0015](../decisions/0015-dead-links-lose-their-href.md)): it loses its `href` (the
  target stays in `data-link`), is shown struck through and carries the visible text "(not found)".
  Without `href` it does nothing and is not in the tab order. A link found out on the click is
  changed the same way, and the error bar says "Target not found." A target the reader may not read
  looks the same, because the server answers both alike.

**Planned.** Links by name only are meant to be resolved by the kernel once it offers a resolver
(an [open question](../README.md#open-questions)); an "external" icon with the text "opens in a new
tab" needs a hook in the frame's renderer. Other `#` targets than the renderer's own `#link:`
(anchors within a text) are not part of this increment.

### Files

A file is not a node: it is an entry in a list of children, addressed by the node that holds it and
its own name. A link or list entry of a file never navigates to the file. On the click the page
fetches the bytes through the frame's `api` (`GET /v1/aspects/{a}/file`), wraps them as
`application/octet-stream`, never with the media type of the answer, and offers them as a download
under the file's name; the temporary address is released after at most 60 seconds. The browser thus
stores the bytes and never shows them as a page in the reader's origin
([decision 0003](../decisions/0003-fixed-rules-for-rendering.md)). In the list of children a file is
a button, not a link.

**Planned:** a preview for plain text files.

## Safety

Wiki text is written by agents and people who write to the wiki, and read by people who may hold
more rights, in their own origin.

**What the module does itself, with every frame:**

1. Text enters the page only as the fragment the frame's renderer returns, or as plain text
   (`textContent`). The module ships no Markdown library and no sanitizer and assigns no HTML of its
   own; a static test ([`test/static/static.test.mjs`](../../test/static/static.test.mjs)) checks
   that. With a frame that exports no renderer, and whenever the renderer throws, text stays plain
   text.
2. Files are never opened as a page in the reader's origin, see [Files](#files).
3. No image is fetched for a page: every `img` in the renderer's result is replaced by text before the
   result enters an element of the page, see [Body](#body) and
   [decision 0014](../decisions/0014-images-as-alternative-text.md).
4. The icon of a default view, a file of another module, is only the mask of an empty element; an
   address outside the icon directory of a module is not used
   ([decision 0023](../decisions/0023-icons-only-as-a-mask.md)). Names, fields and passages of hits
   are plain text.

**What the frame's renderer does (the frame of kernel 0.12).** The renderer and its fixed sanitizer
configuration belong to the frame, are tested there and are described in the kernel's
[browser UI guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#layout):
HTML only, no `style`, no SVG, MathML, frames, embedded
objects or form elements, no `data-*` attributes; raw HTML in the Markdown is shown as text;
`[[…]]` is a link only outside code; every link is classified before it gets an address
(`https:` in a new tab, `mailto:`, node targets handed to the page as `#link:`, everything else as
text with a note).

**What the module requires of a renderer**
([decision 0003](../decisions/0003-fixed-rules-for-rendering.md)) is stricter in form than what the
frame delivers: a list of allowed elements (`p, br, hr, h1–h6, strong, em, del, code, pre,
blockquote, ul, ol, li, table, thead, tbody, tr, th, td, a, img, span`) and attributes. The frame
works with a profile and a list of forbidden parts. Whether it moves to a strict allow list is an
[open question](../README.md#open-questions). A corpus of known injections (script tags, event
attributes, `javascript:`, `data:` and `vbscript:` links, SVG with script, frames, forms, nested raw
HTML, entities that decode to `javascript:`, `[[…]]` inside code) must not run code or produce a
forbidden element; the frame's tests cover such cases, and the module has no browser test of its own
for it yet.

**Second line of defence, delivered in kernel 0.12.0.** The kernel serves
stored contents, texts and view files with
`X-Content-Type-Options: nosniff` and a `sandbox` content security policy
([kernel decision
0020](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/0020-stored-content-is-never-run-as-a-page.md),
see the kernel's
[changelog](https://github.com/i3cm-org/i3cm-base/blob/main/CHANGELOG.md)).
The page's own rule (files never open as a page) stays in force with every kernel.

## Children

A node with children lists them below the body and the Markdown files, under "Contents": each child
node is a link with its name and its type as text, each file a button that downloads it. At the root
of a view the child `_index` is not listed, because it is the start page.

The page reads the children itself: 1,000 per request (`limit=1000`), in at most 5 requests. The header
`I3cm-Next` alone tells whether there is more, and its marker goes back unchanged as `after`: the
kernel leaves out what the reader may not read after it has cut a page, so a page may be short or
empty without being the last. A marker that comes back, or a request that only repeats what is already
there, ends the loop. When the list stops before its end it says
"Shortened, further entries not shown."
([decision 0010](../decisions/0010-bounded-lists-little-caching.md)).

The frame's `fetchAll` is not used here: it is for lists paged by position, and children are paged
by key.

**Search among the children** ([`child-search.ts`](../../i3cm/ui/child-search.ts),
[decision 0024](../decisions/0024-a-search-of-its-own-for-long-lists.md)):

- A list that was shortened before its first readable entry has the field "Search the entries below". Any
  other list has it when it holds an object and either has 20 or more
  entries or is shortened. The kernel searches (`q` and `prefix` at the same route, 100 per page), so
  the search also reaches what the list leaves out. It finds objects only; the page says so.
- Typing searches from two characters on, 150 ms after the last key; Enter searches at once. The finds
  stand in place of the list. An empty field or Escape brings the list back without a request.
- The header `I3cm-Next` alone tells whether there is more: the kernel reads at most 5,000 nodes per
  request, so a page may be empty without being the last. The page goes on by itself until it has
  something new, at most 5 requests in a row; then "Go on searching" is there. A marker that comes back
  ends the search with "the search is incomplete".
- While it runs, what was shown stays, marked `aria-busy`, and
  "searching …" stands next to the field. The number of finds is announced
  (`role="status"`). After "Go on searching" the focus goes to the first new find, unless the reader
  went elsewhere meanwhile. A text typed just before the click is searched instead.
- Errors stand in place of the finds, with the words of the [search](#search); a node that is gone is
  "Not found." When a further page fails the finds stay, and "Search again" goes on from there; when
  the kernel no longer knows the marker (400 `after.unknown`), it starts again from the first page.
- The kernel says nothing here about an index that is still being built, and gives no name in paths, so
  the page keeps no name of a find. The search is not part of the address and ends with the node.
- Below a frozen object the names are those of the time it was frozen, but the kernel searches by what the
  objects hold today: an object renamed since is found by its new name only.

**Planned:** type icons next to the type name.

## Versions

- The button "Versions" opens the frame's version list
([`base-version-history`](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/ui.md#version-history))
  below the top line of the object view. The
  page hands it `api`, `t`, `lang`, the object's id and the wish to only select (`selectOnly`).
  Without that component in the frame the button does nothing.
- **With the frame of kernel 0.12**, the list in its selection mode only reports the chosen version
  (event `version-open`), and the page steps to `&v=<version>`.
- **With an older frame**, the version list works in its own form: it shows the list, an older state
  and the comparison itself and reports no selection to the page.
- **An address with `&v=`** works with every frame. The page asks for the view file at that version
  (`index?…&at=<version>`) and checks the `_version` in the answer
  ([decision 0007](../decisions/0007-versions-attributes-first.md)):
  - if it is the chosen version, the page shows that state completely, front matter and body;
  - if the kernel returned the current state instead, the object view shows the chosen version from
    `GET /v1/objects/{id}?at=<version>` (id, all types, room, the file name of its content
    (`_content.filename`)
    and attributes as they were then, as the kernel would write them in the front matter) and the
    body stays current.
- A band at the top says "State of version <n> — links lead to the current target — back to the
  current version", with "body current" in the second case. "Back to the current version" is a link.
- If the version cannot be read (not found or not visible), the band says "This version is not
  visible." and the object view shows the current state.

**Below a frozen object** the kernel shows what the object points to in its state when it was frozen
(`pinned: true` in the node's entry, node `p:<frozen>:<object>`,
[Earlier versions](https://github.com/i3cm-org/i3cm-base/blob/main/docs/developer/api.md#earlier-versions)).
A band then says "As it was when "<name>" was frozen — to the current state"; the link leads to the
object's lasting address. The name is that of the breadcrumb with the id in `via`; without it the band
says "the object above it".

The object may not be readable today, so the page asks once (`GET /v1/objects/{id}`) and looks at the status
of the answer only. Nothing waits for it. The views of kernel 0.13.0-alpha.3 leave out an object deleted since,
though the object API still gives its earlier state, so there this happens only when the object goes while its
folder is open.
On 403 and 404 "the current state cannot be read" takes the place of the link, and the focus if it stood
there. The kernel does not tell whether the object was deleted, hidden or may no longer be read, so the page
does not either. The object's own address is "Not found." then, like that of any object that is not there.

The id in the object view is text with "Copy", not a link: only the band leads to today. The page does not
ask for the default views and does not say whether the object is frozen,
as both tell of today; there is no button "Versions", and a `v` in the address is dropped. The room is
the one of today: the kernel does not keep the earlier one. Such a node has no body, no files and no
children, only the object view.

**Later:** frozen states and states that arrive through git appear in the same list.

## Errors

What a failed request shows is decided by one function,
[`errors.ts`](../../i3cm/ui/errors.ts). The error bar is an element of the page itself, above the
content, until the frame offers one that modules can use.

| Case | Shown |
|---|---|
| signed out (401) | nothing of its own: the frame's `api` ends the session and shows the sign-in. The page drops what it kept in memory. |
| node or view not found (404), or not allowed (403) | "Not found." in the page; the list of views stays. Never "forbidden". |
| no view file for an object whose entry is there (404) | the children alone, or "This node has no page and no children." |
| version not found or not visible | band "This version is not visible."; the object view shows the current state |
| a node the kernel rejects as malformed (400) | a view opens with the notice "The address is not valid; the page opens a view instead." |
| address not valid | the same |
| too many requests (429) | error bar "Too many requests, please try again in a moment." and "Load again" |
| other server error | error bar "Server error." with the server's hint below it, and "Load again" |
| no connection | error bar "No connection." and "Load again" |
| the search fails | in place of the hits, see [Search](#search); the node is not affected |
| the default views fail | the top line with name and types, no message |
| whether the object is frozen cannot be read | the top line without the mark, no message |
| the current state of what a frozen object points to cannot be read (403, 404) | "the current state cannot be read" in the band, in place of the link |
| asking for that state fails in any other way | the link stays, no message |
| breadcrumbs, children or a Markdown file fail | the rest of the page, with "not loaded" and "Load again" in the place of the part |
| the name of the room fails (other than 403 or 404) | "not loaded" in place of the room's name |
| a download fails | the page stays; the error bar reports it |
| the way to the target of a link cannot be asked for (other than 403 or 404 for a folder) | the link stays; after a click the error bar says "The target cannot be determined right now." |
| front matter line does not parse | the raw line in the object view |
| the search among the children fails | in place of the finds, see [Children](#children) |
| list of children shortened | "Shortened, further entries not shown." |

The page never stays empty without a message and never uses a dialog box.

## Keyboard and screen readers

- Everything is reachable with the keyboard, in the order it appears. The toggle of the object view
  is a button with `aria-expanded` and `aria-controls` that works with Enter and Space and says its
  state as text ("object view, folded"); the button
  "Versions" follows it in the tab order. No control lies inside another.
- After a step to another node, the focus moves to the node's heading, once: children that come later leave it
  where it is. Breadcrumbs are a `nav` with
  a
  label; the last entry carries `aria-current="page"`.
- Links in the page carry a real address as `href`; clicks with Ctrl, Shift or the middle button are
  left to the browser. A link that leads nowhere has no `href`, so it cannot be focused or followed,
  and says "(not found)" as visible text, not only in a tooltip.
- The error bar is announced (`role="alert"`), the version band, "Loading …" and "Loading contents …" are a status
  (`role="status"`). Neither takes the focus away. In the band [below a frozen object](#versions) only the
  sentence is a status, not the link next to it, so that the band is not read out again when the link gives way.
- After a step the focus stays in the search field if it is there. See [Search](#search) for its keys.
- Colour is never the only carrier of information.

## Colours

No fixed colour values: the styles use the frame's tokens with fallback values, and a static test
checks that colours occur only as such fallbacks. Once the frame provides its own colour variables
(`--i3cm-*`), the styles move to them. The styles of rendered Markdown come from the frame; the
module styles its own layout (bar, band, breadcrumbs, children) and, until the frame offers them,
its object view and error bar.

## Texts and tests

- All texts are in [`i3cm/i18n/de.ftl`](../../i3cm/i18n/de.ftl) and
  [`i3cm/i18n/en.ftl`](../../i3cm/i18n/en.ftl): `wiki-title` and every message above, in both
  files. There is no text in the code.
- Whatever a message points to is a link or a button to exactly that target: "back to the current
  version" in the band, "Load again" next to a part that failed, "Download" next to a text that is
  too large. A message may also name the usual way there, but never only describes it. The room and
  the types in the object view are text, not links.
- [`test/ui/logic.test.mjs`](../../test/ui/logic.test.mjs) tests the logic without DOM: address,
  nodes of any spelling, view file, link paths and names in paths, error mapping, object view model, default views, icon
  addresses, search, settings, older versions.
- [`test/ui/component.test.mjs`](../../test/ui/component.test.mjs) tests the component against the
  frame's browser code (start page, object view, default views, search, partial failures, Markdown
  files, links with a renderer of the test, downloads, late answers, another sign-in, the exact requests of each kind of node and step). It needs the frame's `ui/` directory in `I3CM_FRAME_UI` and is skipped without
  it.
- [`test/ui/child-search.test.mjs`](../../test/ui/child-search.test.mjs) tests the search among the
  children the same way.
- [`test/static/static.test.mjs`](../../test/static/static.test.mjs) makes sure the template holds
  only the component, there is no fixed colour, no dialog box, no other HTML assignment, no import
  from outside, the routes of the views are named in `reads.ts` only, `content.ts` touches neither address
  nor navigation, every text key exists in both languages, and the repository carries no internal
  references.
- All run with Node's test runner, in the [CI](../../.github/workflows/ci.yml) too. Rendering and
  sanitizing are tested where they live, in the frame.
