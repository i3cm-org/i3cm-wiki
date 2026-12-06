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
- **Kernel and frame.** The module requires `base`, kernel 0.12 or later, and a frame with the
  building blocks listed under [Requires](../README.md#requires). The release notes name the exact
  versions.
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
is read requests from browsers, one view file per opened page plus small requests for room names,
type labels, children and versions. Resolving links is bounded: at most 50 links per page are
checked in advance, walking the path one folder at a time (each folder is requested once per page),
and a node's children are read in at most 5 requests of 1,000.

## Configuration

None.

## What an operator sees

- Requests of the page appear in the API log like any other browser requests.
- The module writes nothing, so it creates no versions and no transactions.

## Backups

The module stores no data. The room `wiki` is empty and holds no data.
