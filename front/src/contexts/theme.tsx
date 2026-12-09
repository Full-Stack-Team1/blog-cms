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
  const setDark = useCallback((d: boolean) => { setDarkState(d); if (!usesLocalAuth() && signedIn()) void saveTheme(d); }, []);
  const value = useMemo(() => [dark, setDark] as const, [dark, setDark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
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
