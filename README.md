# i3cm-wiki

This repository is the wiki viewer 0.3 for i3cm, for kernel 0.13.0 (from the pre-release 0.13.0-alpha.3 on). For kernel 0.12.8 or later use version 0.2.4.

**i3cm brings agentic work to systems of record.** AI agents are fast, flexible and productive. Business software has to be traceable, true to its data and reliable. i3cm joins the two. Every change is a transaction and creates a new version, nothing is overwritten, and every state can be traced and restored. That makes it safe to let agents work directly on the data a business depends on. The same base scales from one person's knowledge store to replacing an ERP.

**Agents work the way they already do.** Today's agents are at home with Unix tools and file systems: `ls`, `cat`, `grep`, `find`, editors and pipes. i3cm meets them there instead of inventing a protocol of their own. The data appears as a file system, and Unix tools read and write it, with the same rights and the same versioning as the API. Agents need no adapter and no training on a new interface, so they work at full speed; our current tests confirm this.

**From notes to an application — if you want one.** Agents like to work in plain Markdown files: notes, decisions, task lists. In i3cm such a working folder is data from the first line — every file is an object with a type and a history — and it can stay that way: flexible, changed by agents and people as the work requires. When a way of working has proven itself, it can be turned into an application with rights, checks and a user interface, while the files remain the same objects. An existing wiki is brought in with one tool, and a mere pile of documents is first turned into such a wiki the way agents already do well.

**Quickstart.** One command starts i3cm on your machine: `podman run --rm -it -v $XDG_RUNTIME_DIR/podman/podman.sock:/run/podman.sock ghcr.io/i3cm-org/i3cm-start:<version> up single`. Details, Docker, macOS and Windows, and the start prompts for agents are in [i3cm-start](https://github.com/i3cm-org/i3cm-start) ([start prompts](https://github.com/i3cm-org/i3cm-start/tree/main/prompts)).

**Under heavy development.** i3cm is young and moves fast. Interfaces, data formats and module contracts are not stable yet, and by design they will change until 1.0. Pin exact versions and expect breaking changes.

**Built with agentic software engineering.** Agents write most of the code, tests and documentation. People set the direction, make the decisions and are responsible for the result. Agents built on other models than the one that wrote a change review it, and every design decision is recorded.

**Free as a base, open for business.** We believe that base software like this should be free: it opens up many possibilities and leaves users in control of their own systems. That is why i3cm is open source under Apache-2.0. We invite everyone to contribute general-purpose modules as open source too, and we also want specialised software on top of i3cm to be offered under commercial licenses. Apache-2.0 allows both, and its explicit patent grant protects everyone who uses or contributes to i3cm.

**Contributions welcome.** Ideas, questions, bug reports and code are all welcome. Topics where help is especially wanted are collected in the [Discussions](https://github.com/i3cm-org/i3cm-base/discussions). The [documentation](https://github.com/i3cm-org/i3cm-base/tree/main/docs) explains the concepts.

**This repository** is the `wiki` module of [i3cm](https://github.com/i3cm-org/i3cm-base). Modules bring the business functions, such as tasks, documents and mail. The kernel provides objects, versions, rights and the interfaces for people and agents.

The module's namespace is `wiki:`. It lets people read, in the browser, the wiki that agents keep
on i3cm objects through the file system. A page shows one node as the kernel presents it to agents:
a collapsible view of the object at the top (types, attributes, room, version), the Markdown below
(the body of the kernel's view file and the Markdown files of the node), the node's children, and
links that lead on to the next object. Pages are read-only.

The module brings no types and no storage of its own. It reads the same Markdown view with front
matter that the file system shows, through the public API and with the reader's own rights.

**State.** This is version 0.3: the viewer with a search over everything, a search in long lists and the
default views of the types. With the browser frame of kernel 0.12 or later, which exports its Markdown renderer to modules, text is rendered and
links can be followed; with an older frame the same module shows text as plain text. For parts the
frame does not offer to this page, the module carries small fallbacks of its own. What is built and
what is planned is listed in [docs/README.md](docs/README.md#state); release notes are in
[CHANGELOG.md](CHANGELOG.md).

**Search over objects that look like a wiki.** Inside, i3cm is an object model: typed objects with
attributes, texts, rooms and versions. Outside, agents and people see it as a wiki of Markdown files
with front matter. The kernel indexes the objects themselves, not generated files, and checks the
reader's rights for every hit. The page offers that search: words typed above the page find objects in
everything the reader may read, and each hit leads to the object shown as a wiki page.

## Layout

- [`i3cm/module.ts`](i3cm/module.ts) — module manifest
- [`i3cm/ui/wiki.html`](i3cm/ui/wiki.html) — the page template
- [`i3cm/ui/wiki.ts`](i3cm/ui/wiki.ts) — the `<wiki-viewer>` component
- [`i3cm/ui/content.ts`](i3cm/ui/content.ts) — the content of one node: heading, bands, object view, body, Markdown
  files, links, downloads
- [`i3cm/ui/reads.ts`](i3cm/ui/reads.ts) — every request to the views, one function per route, without state
- [`address.ts`](i3cm/ui/address.ts), [`frontmatter.ts`](i3cm/ui/frontmatter.ts),
  [`links.ts`](i3cm/ui/links.ts), [`object-view-model.ts`](i3cm/ui/object-view-model.ts),
  [`search.ts`](i3cm/ui/search.ts), [`child-search.ts`](i3cm/ui/child-search.ts), [`errors.ts`](i3cm/ui/errors.ts),
  [`settings.ts`](i3cm/ui/settings.ts) in `i3cm/ui/` — its logic
  without DOM (`child-search.ts` also holds the field and its finds)
- [`i3cm/ui/icons/wiki.svg`](i3cm/ui/icons/wiki.svg) — the icon of the page
- [`i3cm/i18n/de.ftl`](i3cm/i18n/de.ftl), [`i3cm/i18n/en.ftl`](i3cm/i18n/en.ftl) — texts
- [`test/ui/`](test/ui/) — tests of the browser code (Node's test runner, no browser; the component
  test needs the frame's `ui/` directory in `I3CM_FRAME_UI`)
- [`test/static/`](test/static/) — static checks of templates, styles and texts
- [`test/browser/`](test/browser/README.md) — tests in a real browser against a running instance, with
  the data in [`test/fixture/`](test/fixture/)
- [`docs/`](docs/README.md) — documentation, starting at [docs/README.md](docs/README.md)

## Documentation

| You are | Read |
|---|---|
| an operator of an instance | [docs/operator/](docs/operator/README.md) |
| a tenant administrator | [docs/tenant-admin/](docs/tenant-admin/README.md) |
| a developer of the module, or linking to the wiki from elsewhere | [docs/developer/ui.md](docs/developer/ui.md), [linking to the wiki](docs/README.md#linking-to-the-wiki) |
| interested in why it is built this way | [docs/decisions/](docs/decisions/README.md) |

License: [Apache-2.0](LICENSE)
