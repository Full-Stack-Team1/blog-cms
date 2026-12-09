// 블로그 관리 설정 (button_action.md 8-13): GET /api/blog/settings once per screen, PATCH with If-Match on [변경사항 저장].
import { useEffect } from "react";
import { api } from "./api";
import { usesLocalAuth } from "./local-auth";

export type BlogSettings = {
  mobile: { autoLink: string };
  contents: { defaultState: string; paragraphSpace: string; ccl: string };
  category: { nameLength: number; showCount: boolean; showNew: boolean; newDays: number };
};

let revision = 1;

/** The saved settings fill the screen once (server mode only); the stand-in values stay in vite dev. */
export function useBlogSettings(fill: (s: BlogSettings) => void) {
  useEffect(() => {
    if (usesLocalAuth()) return;
    let live = true;
    void api<BlogSettings>("GET", "/api/blog/settings").then((r) => {
      if (!live || !r.ok) return;
      revision = r.revision ?? 1;
      fill(r.data);
    });
    return () => { live = false; };
    // fill only sets this screen's state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** [변경사항 저장]: only the part this screen shows. Returns the server's sentence on failure; vite dev saves nothing. */
export async function saveBlogSettings(patch: Partial<{ [K in keyof BlogSettings]: Partial<BlogSettings[K]> }>): Promise<string | null> {
  if (usesLocalAuth()) return null;
  const r = await api("PATCH", "/api/blog/settings", patch, { "If-Match": String(revision) });
  if (!r.ok) return r.error ?? "저장하지 못했어요.";
  revision = r.revision ?? revision + 1;
  return null;
}

/** Save, then `done` (the button turns off); vite dev has no server, so it is done at once. */
export function saveSettingsThen(patch: Parameters<typeof saveBlogSettings>[0], done: () => void, say: (text: string) => void) {
  if (usesLocalAuth()) { done(); return; }
  void saveBlogSettings(patch).then((err) => (err ? say(err) : done()));
}
