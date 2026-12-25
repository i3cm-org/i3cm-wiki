# Changelog

Release notes of the `wiki` module, newest first.

## 0.4.0 (unreleased)

For kernel 0.13.0, from the pre-release 0.13.0-beta.1 on. Upgrade the kernel first.

**New**

- The frame's tree of all views stands beside the page and leads it: the choice of a view, its entries, groups,
  folders and files. Back and Forward select the node in the tree again.
- A file chosen in the tree is shown at its node: a Markdown file is unfolded, any other marked in the list. It is
  not downloaded by itself.
- After a choice in the tree the focus stays there, and the name of the new node is announced.
- "Close search" above the hits leads back to the node.

**Changed**

- The page no longer has a choice of views, breadcrumbs, a list of child nodes and a search in long lists of its
  own. The files of a node stay below its text, now under "Files".
- A folder, a group and the root of a view without a start page say "The entries are in the tree."
- The search field above the page is called "Search everywhere".
- The page remembers the view last used in the tree and opens it when the address names none.
- The focus goes to the heading after a step in the page itself, after "Close search", and after Back and Forward when
  it stood in the page, but no longer when the page opens.
- The root of a view is written as an empty `n=` in addresses.

Addresses shared before stay valid.

## 0.3.2 (2026-12-25)

For kernel 0.13.0, from the pre-release 0.13.0-alpha.3 on, like 0.3.1.

**Changed**

- The text of an object appears as soon as it is there and no longer waits for the list of its children. Until
  that arrives, "Loading contents …" stands below the text.
- A link to an object by its id (`/_id/<uuid>`) has the object's lasting address from the start, so a new tab,
  the middle mouse button and "copy address" work. A plain click still looks in the view shown first.

**Fixed**

- When the breadcrumbs could not be loaded, a relative link in the body was looked for from the root of the view:
  it could look dead or lead to another node of the same name. Now it stays a link, and a click asks for the
  breadcrumbs again. If that fails too, the page says "The target cannot be determined right now."
- A link is no longer shown as "not found" only because a request on the way to its target failed.
- A link followed just before the reader left the page no longer changes the address afterwards.

## 0.3.1 (2026-12-25)

For kernel 0.13.0, from the pre-release 0.13.0-alpha.3 on, like 0.3.0.

**New**

- The opened object view has a link "Open object" next to the id. It leads out of the wiki to the object in
  the application.

**Changed**

- For every node below a frozen object the page asks once more whether the object can be read today. If not, it
  says "the current state cannot be read" in place of a link that would lead to "Not found.". The views of
  kernel 0.13.0-alpha.3 no longer list an object deleted since, so for now this is rare.
- The id of a node below a frozen object is text to copy, no longer a link to the object of today.

## 0.3.0 (2026-12-25)

For kernel 0.13.0, from the pre-release 0.13.0-alpha.3 on. Upgrade the kernel first: kernels from 0.12.2 on
that are older refuse to install this version. For kernel 0.12.8 or later stay with 0.2.4.

**New**

- A search among the children of a node: a field above lists of 20 or more entries, or shortened ones.
  The kernel searches, so it also finds what the shortened list leaves out. It finds objects, not
  folders, groups or files.
- The wiki page declares an icon, which the kernel requires of such pages from now on. The frame of
  0.13.0-alpha.3 does not show it yet.

**Changed**

- The list of children follows the marker of the kernel (`I3cm-Next`). A page the kernel answers short,
  because it leaves out what the reader may not read, no longer ends the list.

## 0.2.4 (2026-12-25)

For kernel 0.12.8 or later.

**Added**

- What a frozen object points to is shown as it was when that object was frozen. The page now says so
  and links to the current state, and no longer mixes in the default views of today.
- [Decision 0006](docs/decisions/0006-visible-through-an-empty-room.md) (who is offered the page) is
  accepted: confirmed on a running instance, and part of the browser tests.

## 0.2.3 (2026-12-24)

**Added**

- The object view says when an object is frozen. This takes one more request per node.

## 0.2.2 (2026-12-24)

**Fixed**

- Nothing is fetched for an image in a text any more. The page replaced images by their alternative text
  only after the text had entered the page, and by then the browser had asked the frame's own origin
  for each image with a relative path (listed under 0.2.1 as known).

## 0.2.1 (2026-12-24)

**Fixed**

- A search hit, or a link to `/_id/…`, whose object does not stand in the view shown opened in that
  view all the same, as an empty page without the object's files. It now opens at its lasting address.
  The kernel's `locate` answers for such objects too, with a chain of only the object itself; the page
  now takes such a chain only for an object of the view's entry type or of a type below it. Parts that
  a view shows only below their whole open at their lasting address as well.
- A list of views asked for before another sign-in is no longer kept for the new one.

**Known**

- For an image with a relative path in a text the browser asks the frame's own origin for the file before
  the page shows the alternative text; it gets nothing. Never the API, never another server. Until now
  the documentation said that nothing is fetched.

**Tests**

- Tests in a real browser against a running kernel, with their own data
  ([test/browser/](test/browser/README.md)): the search, the keyboard and the icons, which 0.2.0 named
  as not tested yet, the default views, links, files, hostile text, rights and earlier versions. What
  they leave out is listed there.

## 0.2.0 (2026-12-24)

The search and the default views, for kernel 0.12.8 or later.

**New**

- A search field above the page: words over everything the reader may read, while typing or with
  Enter; hits with icon, name, type and the matching passage; further pages; types without a default
  view on request.
- A search has an address (`&q=`, `&all=1`) that can be shared, and makes one entry in the history.
- The top line of the object view comes from the default views of the object's types: icon, name and
  type; opened, the description, fields and links to views of the application.
- The module names its place in the colour scheme (`color` in the manifest).

**Changed**

- An address with `q` and without a view shows the hits; until now it showed the start.

**Not tested yet**

- The search, the keyboard and the icons in a real browser against a running kernel. The logic and the
  component are tested without a browser.

## 0.1.0 (2026-12-20)

First increment of the wiki viewer, for kernel 0.12.8 or later. Details are in
[docs/README.md](docs/README.md#state).

**What it does**

- A read-only page with its own address, shareable and with a working back button.
- The list of views, the start page of a view, breadcrumbs and the list of children (up to 5,000).
- The object view from the front matter, collapsed to its top line, with a "Versions" button.
- The body and the Markdown files of a node below it; other files as downloads.
- With the frame of kernel 0.12: text rendered as Markdown, links by path and by object id that can
  be followed, dead links marked, a version chosen in the frame's version list, and `pageHref` for
  other modules that link to the wiki.
- An older version by address (`&v=`), with a band that says what is shown.
- Errors and partial failures with a way to load again; two browser settings, nothing else stored.
- The page declared in the manifest by name and level (`main`, `work`), with the profile
  `wiki:reader` as its requirement.

**What it needs**

- Built and tested against kernel 0.12.8 and its frame.
- The page declaration in the manifest needs kernel 0.12.1.
- For the page to be offered by profile in the browser, kernel 0.12.7 or later. Guardians and
  tenant administrators are offered the page also without `wiki:reader`.
- With an older frame, text is shown as plain text.

**Not part of 0.1**

- The search and the standard view per type (planned for a later version).
- Images shown as images (shown as their alternative text); a preview for plain text files.
- Editing, static export, differences between versions, comments.
