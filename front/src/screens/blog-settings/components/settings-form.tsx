// A 설정 page made of rows (기본 서체 · 방문집계 보호 · 콘텐츠 공유 · 차단 설정 · 댓글·안부글 권한): each row is a picker or a text box.
import { useState } from "react";
import type { SettingForm } from "@/dummy/blog-settings";
import { SettingsHead } from "./settings-head";
import { SettingsRow } from "./settings-row";
import { SettingsSave } from "./settings-save";

export function SettingsForm({ form }: { form: SettingForm }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(form.rows.map((r) => [r.key, r.value])));
  const [dirty, setDirty] = useState(false);
  const set = (k: string, v: string) => { setValues((s) => ({ ...s, [k]: v })); setDirty(true); };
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
      <SettingsSave dirty={dirty} onSave={() => setDirty(false)} />
    </section>
  );
}
