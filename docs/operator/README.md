# Operator guide: the `wiki` module

This page covers what an operator of an i3cm instance needs to know about the `wiki` module.
Everything that applies to every module (installing packages, trusted keys, module sync, backups) is
described once in the kernel's
[operator guide](https://github.com/i3cm-org/i3cm-base/blob/main/docs/operator/README.md) and only
referred to
here. Who sees the page inside a tenant is described in
[../tenant-admin/](../tenant-admin/README.md).

## Package and versions

This section describes how releases
are delivered by the [release pipeline](../../.github/workflows/ci.yml).
What is built is listed under [State](../README.md#state).

- **Optional module.** `wiki` is not mandatory. Install it on the instance
  ([installing
  modules](https://github.com/i3cm-org/i3cm-base/blob/main/docs/operator/tenants-and-modules.md#installing-modules)),
  then activate it in the tenants that want it.
- **Package.** A release is a package `wiki-<version>.tar.gz` with its signature
  `wiki-<version>.tar.gz.sig`. It holds the manifest, the page template, the browser code and the
  texts. There is no WebAssembly component. Packages are built from a tag `v<x.y.z>` and signed in
  the release pipeline with the key of i3cm-org.
- **Kernel and frame.** The module requires `base` and kernel 0.13.0, from the pre-release 0.13.0-alpha.3
  on, against which it is built and tested. Upgrade the kernel first, then the module: kernels from 0.12.2 to
  0.13.0-alpha.1 refuse to install it, with the error `module.bad_part`, because they do not know a
  pre-release as smallest kernel. For kernel 0.12.8 or later stay with version 0.2.4. What it needs of
  the browser frame is listed under [Requires](../README.md#requires). With the frame of these kernels
  wiki text is rendered as Markdown; with an older frame the page shows it as plain text.
- **Versions.** i3cm is not stable before 1.0: pin exact versions of the kernel and of the module,
  and read the release notes ([CHANGELOG.md](../../CHANGELOG.md)) before an upgrade.

## Installing and upgrading

```sh
i3cm-server module install wiki-<version>.tar.gz          # reads wiki-<version>.tar.gz.sig
i3cm-server module install wiki@<version> --registry <url or file>
```

The package is in force after the next start of the main containers. The kernel's module sync then
creates the room `wiki` and the profile `wiki:reader` in every tenant where the module is active.
The frame offers the page only to the people the kernel lists it for:
those who hold `wiki:reader`, and guardians and tenant administrators. See
[who sees the page](../tenant-admin/README.md#who-sees-the-page).

## Load and behaviour

The module runs nothing on the server: no schedules, no generators, no hooks, no account. Its load
is read requests from browsers.

Once per sign-in: the list of views (`GET /v1/aspects`) and the account (`GET /v1/me`). The list of
views is asked again if it could not be read.

Opening a node costs:

- one request each for the node's entry, its breadcrumbs and its children, and for an object one for
  its view file;
- for an object one request each for its default views and for its state (frozen or not); neither for an
  earlier version;
- for what a frozen object points to one request instead, whether it can be read today; when it cannot, the
  kernel answers 403 or 404, which is no fault;
- small requests for the room name (per opened object) and for type descriptions (once per type and
  sign-in);
- one request for the first Markdown file of the node, if it has one; further Markdown files are
  fetched only when a reader opens them. A file whose listed size is above 1 MiB is not fetched for
  display; a larger text that was fetched anyway (the list named no size) is not shown;
- following a link in the body of a node whose breadcrumbs failed asks for them once more;
- following a link to an object id costs one `locate` request; an older version one request for the
  object at that version.

The bounds ([decision 0010](../decisions/0010-bounded-lists-little-caching.md),
[decision 0008](../decisions/0008-bounded-link-resolution.md)):

- a node's children are read in at most 5 requests of 1,000;
- a search among them sends at most 5 requests in a row; the kernel reads up to 5,000 nodes for each;
- links are checked in advance only where text is rendered as Markdown, at most 50 per rendered
  text (the body, each Markdown file), walking the path one folder at a time (each folder is
  requested once per opened node);
- nothing is fetched for images.

The page keeps nothing across sign-ins
([decision 0016](../decisions/0016-caches-bound-to-the-sign-in.md)).

## Configuration

None.

## What an operator sees

- Requests of the page appear in the API log like any other browser requests.
- Downloads go through the API with the reader's session, never by direct navigation to a file.
  Since kernel 0.12.0 the kernel also serves files with `nosniff` and a
  `sandbox` content security policy ([kernel decision
  0020](https://github.com/i3cm-org/i3cm-base/blob/main/docs/decisions/0020-stored-content-is-never-run-as-a-page.md)).
- With an older frame that checks views by module or reads a node ahead, the frame may show a notice
  of its own above the wiki page for views of other modules or for folders. That is a limit of such
  frame versions, not a fault of the instance.

## Backups

The module stores no data. The room `wiki` is empty and holds no data.
