// Node 25+ has its own global localStorage/sessionStorage (Web Storage). Without --localstorage-file they are undefined,
// and because the names already exist, Vitest's jsdom environment does not put jsdom's storage there. Tests that use
// localStorage then failed with "Cannot read properties of undefined" on Node 26 but passed on Node 22 (troubleshooting TS-2).
// Point the globals at jsdom's own storage. Node 22 (no global storage) and the browser are not affected.
const dom = (globalThis as { jsdom?: { window: Window } }).jsdom;
if (dom) {
  for (const name of ["localStorage", "sessionStorage"] as const) {
    if (globalThis[name] === undefined) Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
  }
}
