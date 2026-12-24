# Tests in a real browser

They open the page in Chromium against a running instance, as three people with different rights. They
are not part of CI, which has no instance; run them before a release.

**You need**

- an instance for testing, of kernel 0.12.8 or later with its UI image, that accepts unsigned packages
  (`I3CM_ALLOW_DEVELOPMENT` and `I3CM_ALLOW_UNSIGNED_PACKAGES`; never a production instance) and that
  people can sign in to over the address used here, for example `http://localhost:8090` as a
  single-user installation;
- the kernel's test module `sample` (`tests/modules/sample` in the kernel's repository) and this
  module, packed with the kernel's `pack.mjs` and installed;
- a new, empty tenant with the module `wiki` activated, and a token of its administrator;
- `playwright-core` and a Chromium.

**Load the data, once per tenant.** [`../fixture/wiki.json`](../fixture/wiki.json) names rooms, people,
objects and texts; the loader creates them over the public API and prints their ids:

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

Each run signs the three people in through new invitations; the kernel takes ten a minute and keeps
twenty devices per person, so use a new tenant after some twenty runs.

**Not covered:** the page in a person's own screen reader (the tests read the accessibility tree),
other browsers than Chromium, and the errors a healthy instance does not give (they are tested without
a browser in [`../ui/`](../ui/)).
