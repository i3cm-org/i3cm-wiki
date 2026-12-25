// Loads wiki.json into an empty tenant over the public API and prints the ids by name as JSON.
//   I3CM_TOKEN=<token of an administrator> node test/fixture/load.mjs http://localhost:8090
import fs from "node:fs";
import path from "node:path";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const token = process.env.I3CM_TOKEN;
if (!base || !token) {
  console.error("usage: I3CM_TOKEN=<token> node load.mjs <address of the instance>");
  process.exit(2);
}
const fixture = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "wiki.json"), "utf8"));

async function call(method, route, body, headers = {}) {
  const raw = typeof body === "string";
  const res = await fetch(base + route, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": raw ? "text/plain" : "application/json", ...headers },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

const ids = { root: (await call("GET", "/v1/rooms")).root };
const create = async (room, types) => (await call("POST", "/v1/objects", { room: ids[room], types })).created.new;
const fill = (text) => text.replace(/\{\{(\w+)\}\}/g, (_, ref) => {
  if (!ids[ref]) throw new Error(`unknown name ${ref}`);
  return ids[ref];
});

for (const r of fixture.rooms) ids[r.ref] = await create("root", { "base:Room": { name: r.name } });
for (const p of fixture.persons) {
  ids[p.ref] = await create("root", {
    "base:Person": { lastName: p.lastName, firstName: p.firstName },
    "base:PersonAccount": { login: p.login },
  });
  for (const a of p.assign) {
    await call("POST", "/v1/assignments", { profile: a.profile, carrier: ids[p.ref], ...(a.room && { room: ids[a.room] }) });
  }
}
// "links": an object may point to one listed before it, as an attachment does to its mail, or to several
for (const o of fixture.objects) {
  const ops = Object.entries(o.links ?? {}).flatMap(([reference, to]) => [to].flat().map((ref) => ({ op: "link", reference, from: "new", to: ids[ref] })));
  if (!ops.length) { ids[o.ref] = await create(o.room, o.types); continue; }
  ops.unshift({ op: "create", ref: "new", room: ids[o.room], types: o.types });
  ids[o.ref] = (await call("POST", "/v1/orders", { ops })).created.new;
}
// texts and contents after all objects exist: they name each other
for (const o of fixture.objects) {
  for (const [type, text] of Object.entries(o.texts ?? {})) await call("PUT", `/v1/objects/${ids[o.ref]}/texts/${type}`, fill(text));
  if (o.content) {
    await call("PUT", `/v1/objects/${ids[o.ref]}/content`, fill(o.content.text), { "Content-Type": o.content.mediaType, "X-Filename": o.content.filename });
  }
}
for (const u of fixture.updates) await call("PATCH", `/v1/objects/${ids[u.ref]}`, { types: u.types });
// after every change to these objects: a frozen object takes no more
for (const ref of fixture.freeze) await call("POST", `/v1/objects/${ids[ref]}/freeze`);
// what a frozen object points to moves on
for (const u of fixture.afterFreeze) await call("PATCH", `/v1/objects/${ids[u.ref]}`, { types: u.types });
// or goes; its id stays in the output
for (const ref of fixture.deleteAfterFreeze) await call("DELETE", `/v1/objects/${ids[ref]}`);
for (const r of fixture.repeat) {
  const op = (n) => ({ op: "create", ref: `r${n}`, room: ids[r.room], types: JSON.parse(JSON.stringify(r.types).replaceAll("{{n}}", String(n))) });
  for (let from = 1; from <= r.count; from += 100) {
    const ops = Array.from({ length: Math.min(100, r.count - from + 1) }, (_, i) => op(from + i));
    await call("POST", "/v1/orders", { ops });
  }
}
console.log(JSON.stringify(ids, null, 1));
