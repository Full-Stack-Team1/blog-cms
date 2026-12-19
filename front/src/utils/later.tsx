// Screens that are downloaded when they are first needed (#611), so the blog home starts with less code.
// later() wraps one screen; loadScreensAhead() fetches the rest once the person starts using the page, so the next screen opens at once.
import { lazy, type ComponentType, useState } from "react";

const ahead: (() => Promise<unknown>)[] = [];
const RELOADED = "registro.reloaded";
/** A second failure this soon after a reload means the reload did not help. */
const RELOAD_GAP_MS = 10_000;

/**
 * A missing file usually means a new version was deployed while this page was open: its old file names are gone, and a
 * reload gets the new ones. Returns false when that was just tried or the device is offline.
 */
function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED) ?? 0);
    if (!navigator.onLine || Date.now() - last < RELOAD_GAP_MS) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function CannotLoad() {
  return (
    <p className="bl-empty is-page" role="alert">
      화면을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. <button type="button" className="bl-chip" onClick={() => window.location.reload()}>다시 시도</button>
    </p>
  );
}

/**
 * Draw it inside <Suspense>. `keep: false` leaves a large screen out of loadScreensAhead(). `at`: the addresses that open this
 * screen; arriving at one directly downloads it alongside the app instead of after it.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>, { keep = true, at }: { keep?: boolean; at?: RegExp } = {}): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  const get = () => load().then((screen) => { ready = screen; return screen; });
  const Slow = lazy<ComponentType<P>>(() => get().then(
    (screen) => ({ default: screen }),
    // Never settles while the page reloads, so nothing flashes before it.
    () => (reloadForNewVersion() ? new Promise<never>(() => {}) : { default: CannotLoad as ComponentType<P> }),
  ));
  if (keep) ahead.push(get);
  if (at?.test(window.location.pathname)) void get().catch(() => {}); // a failure is handled when it is drawn
  return function Later(props: P) {
    // Chosen once per visit: swapping it later would start the screen over and lose what was typed.
    const [Screen] = useState<ComponentType<P>>(() => ready ?? (Slow as unknown as ComponentType<P>));
    return <Screen {...props} />;
  };
}

/** Fetch every kept screen; one that fails is fetched again when it is opened. */
export const loadScreensAhead = () => Promise.allSettled(ahead.map((get) => get()));

const FIRST_USE = ["pointermove", "pointerdown", "touchstart", "keydown", "wheel"] as const;
/** Calls loadScreensAhead() at the first sign of use, unless the device asks to save data. Returns the cleanup. */
export function loadScreensOnFirstUse(): () => void {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return () => {};
  const stop = () => { for (const e of FIRST_USE) window.removeEventListener(e, start); };
  const start = () => { stop(); void loadScreensAhead(); };
  for (const e of FIRST_USE) window.addEventListener(e, start, { passive: true });
  return stop;
}
