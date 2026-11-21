// Light/dark screen shared by every page (the blog and the editor), set by the sun/moon buttons.
// Kept in memory only: data is never stored in the browser (team rule 6), so it is saved with the account
// once the backend has a user API (button_action.md 8-1), and a reload starts light until then.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type ThemeState = readonly [dark: boolean, setDark: (dark: boolean) => void];
const ThemeContext = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const value = useMemo(() => [dark, setDark] as const, [dark]);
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
