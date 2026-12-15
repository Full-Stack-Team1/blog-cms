// Light/dark screen shared by every page (the blog and the editor), set by the sun/moon buttons.
// Kept in memory only: data is never stored in the browser (team rule 6), so it is saved with the account
// once the backend has a user API (button_action.md 8-1), and a reload starts light until then.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usesLocalAuth } from "@/utils/local-auth";
import { saveTheme, signedIn, useServerData } from "@/utils/server-data";

type ThemeState = readonly [dark: boolean, setDark: (dark: boolean) => void];
const ThemeContext = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDarkState] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  // Signed in: start from the account's theme (GET /api/me) and save each change (PATCH /api/me).
  const version = useServerData();
  useEffect(() => { const me = signedIn(); if (me) setDarkState(me.theme === "dark"); }, [version > 0 && signedIn()?.id]);
  // 저장하지 못하면 (유저 시나리오 C6: 429 등) 원래 테마로 되돌리고 잠깐 알린다. 그대로 두면 새로고침 때 말없이 바뀐다.
  const [failed, setFailed] = useState(false);
  const setDark = useCallback((d: boolean) => {
    setDarkState(d);
    if (usesLocalAuth() || !signedIn()) return;
    void saveTheme(d).then((saved) => { if (!saved) { setDarkState(!d); setFailed(true); } });
  }, []);
  useEffect(() => {
    if (!failed) return;
    const timer = window.setTimeout(() => setFailed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [failed]);
  const value = useMemo(() => [dark, setDark] as const, [dark, setDark]);
  return (
    <ThemeContext.Provider value={value}>
      {children}
      {failed && <p className="bl-notice" role="status">테마를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
    </ThemeContext.Provider>
  );
}

/** [dark, setDark]. Outside a ThemeProvider (single-screen tests) each screen keeps its own. */
export function useTheme(): ThemeState {
  const shared = useContext(ThemeContext);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    if (!shared) document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [shared, dark]);
  return shared ?? [dark, setDark];
}
