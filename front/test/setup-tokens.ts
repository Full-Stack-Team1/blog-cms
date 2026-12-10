// jsdom does not load globals.css: put the :root tokens on <html> so components that read
// tokens (cssToken/cssLength in theme.ts) see the same values as in the browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { configure } from "@testing-library/react";

// findBy*/waitFor wait 1s by default. With the whole suite on many workers (and a dev server running)
// a save → create day → navigate chain can take longer, so async UI tests failed now and then.
const ASYNC_UI_TIMEOUT_MS = 5000;
configure({ asyncUtilTimeout: ASYNC_UI_TIMEOUT_MS });

if (typeof document !== "undefined") {
  const tokens = readFileSync(join(__dirname, "../src/ui/tokens.css"), "utf8");
  const root = tokens.slice(tokens.indexOf(":root {"), tokens.indexOf("}", tokens.indexOf(":root {")));
  for (const [, name, value] of root.matchAll(/(--[\w-]+):\s*([^;]+);/g)) document.documentElement.style.setProperty(name, value.trim());
  document.documentElement.style.fontSize = "16px";
  // jsdom has no layout, so window.scrollTo only prints "Not implemented". Pages call it on every route change
  // (hooks/use-scroll-memory.ts): move scrollY and fire "scroll" like a browser, so tests can check where a page opens.
  window.scrollTo = ((x?: number | ScrollToOptions, y?: number) => {
    const top = typeof x === "object" ? (x.top ?? window.scrollY) : (y ?? 0);
    Object.defineProperty(window, "scrollY", { value: top, configurable: true, writable: true });
    window.dispatchEvent(new Event("scroll"));
  }) as typeof window.scrollTo;
}
