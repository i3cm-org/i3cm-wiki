# Operator guide: the `wiki` module

This page covers what an operator of an i3cm instance needs to know about the `wiki` module.
Everything that applies to every module (installing packages, trusted keys, module sync, backups) is
described once in the kernel's
[operator guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/operator/README.md) and only referred to
here. Making the page visible inside a tenant is described in
[../tenant-admin/](../tenant-admin/README.md).

## Package and versions

- **Optional module.** `wiki` is not mandatory. Install it on the instance
  ([installing modules](https://github.com/i3cm-org/i3cm-base/blob/main/docs/operator/tenants-and-modules.md#installing-modules)),
  then activate it in the tenants that want it.
- **Package.** A release is a package `wiki-<version>.tar.gz` with its signature
  `wiki-<version>.tar.gz.sig`. It holds the manifest, the page template, the browser code and the
  texts. There is no WebAssembly component. Packages are built from a tag `v<x.y.z>` and signed in the
  release pipeline with the key of i3cm-org.
- **Kernel and frame.** The module requires `base` and is meant for kernel 0.12. What it needs of
  the browser frame is listed under [Requires](../README.md#requires). The release notes name the
  versions a release was tested with, and whether that frame renders wiki text as Markdown or the
  page shows it as plain text.
- **Versions.** i3cm is not stable before 1.0: pin exact versions of the kernel and of the module,
  and read the release notes before an upgrade.

## Installing and upgrading

```sh
i3cm-server module install wiki-<version>.tar.gz          # reads wiki-<version>.tar.gz.sig
i3cm-server module install wiki@<version> --registry <url or file>
```

The package is in force after the next start of the main containers. The kernel's module sync then
creates the room `wiki` and the profile `wiki:reader` in every tenant where the module is active. To
roll back, install the earlier package again.

## Load and behaviour

The module runs nothing on the server: no schedules, no generators, no hooks, no account. Its load
is read requests from browsers. Opening a node costs:

- one request each for the node's entry, its breadcrumbs and its children, and for an object one for
  its view file;
- small requests for the room name and for type descriptions (once per type and sign-in);
- one request for the first Markdown file of the node, if it has one; further Markdown files are
  fetched only when a reader opens them, and files of more than 1 MiB are not fetched for display.

The bounds ([decision 0010](../decisions/0010-bounded-lists-little-caching.md),
[decision 0008](../decisions/0008-bounded-link-resolution.md)):

- a node's children are read in at most 5 requests of 1,000;
- links are checked in advance only where text is rendered as Markdown, at most 50 per rendered
  text, walking the path one folder at a time (each folder is requested once per opened node);
- nothing is fetched for images.

The page keeps nothing across sign-ins
([decision 0016](../decisions/0016-caches-bound-to-the-sign-in.md)).

## Configuration

None.

## What an operator sees

- Requests of the page appear in the API log like any other browser requests.
- Downloads go through the API with the reader's session, never by direct navigation to a file.
- With a frame that checks views by module or reads a node ahead, the frame may show a notice of its
  own above the wiki page for views of other modules or for folders. That is a known limit of such
  frame versions, not a fault of the instance; see [open questions](../README.md#open-questions).
- The module writes nothing, so it creates no versions and no transactions.

## Backups

The module stores no data. The room `wiki` is empty and holds no data.
