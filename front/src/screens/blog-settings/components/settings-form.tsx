// A 설정 page made of rows (기본 서체 · 방문집계 보호 · 콘텐츠 공유 · 차단 설정 · 댓글·안부글 권한): each row is a picker or a text box.
// 기본 서체 and 콘텐츠 공유 are saved in the blog settings (PATCH /api/blog/settings { font } / { share }, button_action.md 8-15);
// the others have no server place yet and stay in this tab.
import { useState } from "react";
import type { SettingForm } from "@/dummy/blog-settings";
import { useBlogCtx } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings } from "@/utils/blog-settings";
import { SettingsHead } from "./settings-head";
import { SettingsRow } from "./settings-row";
import { SettingsSave } from "./settings-save";

export function SettingsForm({ form, section }: { form: SettingForm; section?: "font" | "share" }) {
  const { b } = useBlogCtx();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(form.rows.map((r) => [r.key, r.value])));
  const [dirty, setDirty] = useState(false);
  useBlogSettings((s) => { if (section) setValues((v) => ({ ...v, ...s[section] })); });
  const set = (k: string, v: string) => { setValues((s) => ({ ...s, [k]: v })); setDirty(true); };
  const save = () => {
    const done = () => setDirty(false);
    if (!section) { done(); return; }
    saveSettingsThen(section === "font" ? { font: values } : { share: values }, done, b.say);
  };
  return (
    <section className="bs-page">
      <SettingsHead title={form.title} />
      {form.rows.map((r) => (
        <SettingsRow key={r.key} label={r.label} help={r.help}>
          {r.kind === "select"
            ? <select className="bs-select" aria-label={r.label} value={values[r.key]} onChange={(e) => set(r.key, e.target.value)}>{r.options.map((o) => <option key={o}>{o}</option>)}</select>
            : <textarea className="bs-input" aria-label={r.label} rows={r.rows ?? 2} value={values[r.key]} onChange={(e) => set(r.key, e.target.value)} />}
        </SettingsRow>
      ))}
      <SettingsSave local={!section} dirty={dirty} onSave={save} />
    </section>
  );
}
