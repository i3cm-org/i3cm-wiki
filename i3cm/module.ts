import type { ColorDef, PageDef, ProfileDef } from "@i3cm/lib";

/**
 * The wiki page: people read, in the browser, the wiki that agents keep on objects through the file
 * system. Optional module; it brings no types, views, operations or account and writes nothing.
 */
export const module = { name: "wiki", requires: ["base"], minKernel: "0.13.0-alpha.3" };
/** Where the module starts in the colour scheme. */
export const color: ColorDef = { start: 7 };
/** An empty room: it only makes the module visible to the people who may read it. */
export const rooms: string[] = ["wiki"];
export const profiles: ProfileDef[] = [
  /** Makes the page appear; what a person sees in it depends on their rights on the objects. */
  { name: "reader", rights: [
    { sign: "+", art: ["read"], types: ["base:Room"], room: "wiki" } ] },
];
/** The wiki page, listed only for people who hold the profile `reader` in any room. */
export const pages: PageDef[] = [
  { name: "main", level: "work", title: "Wiki", titleKey: "wiki-title", icon: "wiki.svg",
    requires: { profiles: ["reader"] } },
];
