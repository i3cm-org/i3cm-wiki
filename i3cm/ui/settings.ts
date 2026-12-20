// Two settings in the browser, per tenant and account: whether the object view is open, and the
// last view chosen. Nothing else is stored. Every access is guarded; without storage nothing is
// remembered.

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const store = (): Store | null => { try { return (globalThis as { localStorage?: Store }).localStorage ?? null; } catch { return null; } };
const safe = (s: string) => String(s ?? "").replace(/[^A-Za-z0-9_-]/g, "_");

export function keys(tenant: string, account: string) {
  const base = `i3cm.wiki.${safe(tenant)}.${safe(account)}`;
  return { open: `${base}.open`, aspect: `${base}.aspect` };
}

export function readOpen(key: string, s: Store | null = store()): boolean {
  try { return s?.getItem(key) === "1"; } catch { return false; }
}
export function writeOpen(key: string, open: boolean, s: Store | null = store()): void {
  try { s?.setItem(key, open ? "1" : "0"); } catch { /* without storage */ }
}
/** The view remembered, if it is one of `known`; anything else is dropped. */
export function readAspect(key: string, known: string[], s: Store | null = store()): string | null {
  try { const v = s?.getItem(key); return v && known.includes(v) ? v : null; } catch { return null; }
}
export function writeAspect(key: string, aspect: string, s: Store | null = store()): void {
  try { if (/^[A-Za-z0-9_:.-]{1,200}$/.test(aspect)) s?.setItem(key, aspect); } catch { /* without storage */ }
}
