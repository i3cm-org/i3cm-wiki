# Changelog

Release notes of the `wiki` module, newest first.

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
