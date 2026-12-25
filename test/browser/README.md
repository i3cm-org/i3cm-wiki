# Tests in a real browser

They open the page in Chromium against a running instance, as four people with different rights. They
are not part of CI, which has no instance; run them before a release and against every new version of the frame.

**You need**

- an instance for testing, of the kernel version that brings `<base-aspect-tree>` or later, with its UI image, that accepts unsigned packages
  (`I3CM_ALLOW_DEVELOPMENT` and `I3CM_ALLOW_UNSIGNED_PACKAGES`; never a production instance) and that
  people can sign in to over the address used here, for example `http://localhost:8090` as a
  single-user installation;
- the kernel's test module `sample` (`tests/modules/sample` in the kernel's repository) and this
  module, packed with the kernel's `pack.mjs` and installed;
- a new, empty tenant with both modules active (`sample` is mandatory and active by itself; activate
  `wiki`), and a token of its administrator;
- `playwright-core` and a Chromium.

**Load the data, once per tenant.** [`../fixture/wiki.json`](../fixture/wiki.json) names rooms, people,
objects and texts; the loader creates them over the public API, freezes some, deletes one and prints their
ids. A tenant loaded by an older version does not fit newer tests:

```sh
export I3CM_TOKEN=<token> I3CM_URL=http://localhost:8090
node test/fixture/load.mjs $I3CM_URL > ids.json
```

Let PostgreSQL gather statistics before the first search (`ANALYZE`, or wait two minutes for its own
run): right after loading, a search took minutes in our runs.

**Run**

```sh
I3CM_IDS=$PWD/ids.json I3CM_PLAYWRIGHT=/path/to/node_modules/playwright-core \
  I3CM_CHROMIUM=/usr/bin/chromium node --test test/browser/*.test.mjs
```

Each run signs the four people in through new invitations; the kernel takes ten a minute and keeps
twenty devices per person, so use a new tenant after some twenty runs. It also creates two drones
whose tokens are valid for a day.

**Not covered:**

- a person's own screen reader (the tests read the accessibility tree) and browsers other than Chromium;
- errors a healthy instance does not give (tested without a browser in [`../ui/`](../ui/)), and a listing
  shortened after 5,000 entries (tested without a browser);
- an object deleted after what points to it was frozen: the views of kernel 0.13.0-alpha.3 do not list it (the
  text in place of the link is tested with a made-up answer);
- the frame's tree beyond what leads the page: "Load more", its arrow keys, a narrow screen;
- the frame's version list, the versions button by keyboard, a hidden object, an object renamed after
  its address was shared;
- relative links with `../`, and a node and a Markdown file of the same name (tested without a browser).
