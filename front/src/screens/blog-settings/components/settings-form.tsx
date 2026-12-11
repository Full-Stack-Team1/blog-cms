// A 설정 page made of rows (기본 서체 · 방문집계 보호 · 콘텐츠 공유 · 차단 설정 · 댓글·안부글 권한): each row is a picker or a text box.
// 기본 서체 and 콘텐츠 공유 are saved in the blog settings (PATCH /api/blog/settings { font } / { share }, button_action.md 8-15);
// 차단 설정의 스팸 차단과 댓글·안부글 권한의 댓글 쓰기·안부글 쓰기는 { comments } (#329, 안부글 = 방명록 guestbookAudience 2026-12-11).
// The other rows (차단할 단어·사용자) have no server place yet and stay in this tab.
import { useState } from "react";
import type { SettingForm } from "@/dummy/blog-settings";
import { useBlogCtx } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings, type CommentSettings } from "@/utils/blog-settings";

const AUDIENCE: [string, CommentSettings["commentAudience"]][] = [["전체공개", "public"], ["이웃", "neighbor"], ["서로이웃", "mutual"], ["사용 안 함", "none"]];
/** The comments part shown on this page as the rows' labels, and back. */
const label = (a: CommentSettings["commentAudience"]) => AUDIENCE.find(([, v]) => v === a)?.[0] ?? "전체공개";
const audience = (l: string) => AUDIENCE.find(([x]) => x === l)?.[1] ?? "public";
const fromComments = (c: CommentSettings): Record<string, string> => ({ spam: c.spamToTrash ? "사용" : "사용 안 함", comment: label(c.commentAudience), guest: label(c.guestbookAudience) });
const toComments = (v: Record<string, string>, section: "block" | "comment-auth"): Partial<CommentSettings> =>
  section === "block" ? { spamToTrash: v.spam === "사용" } : { commentAudience: audience(v.comment), guestbookAudience: audience(v.guest) };
import { SettingsHead } from "./settings-head";
import { SettingsRow } from "./settings-row";
import { SettingsSave } from "./settings-save";

export function SettingsForm({ form, section }: { form: SettingForm; section?: "font" | "share" | "block" | "comment-auth" }) {
  const { b } = useBlogCtx();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(form.rows.map((r) => [r.key, r.value])));
  const [dirty, setDirty] = useState(false);
  useBlogSettings((s) => {
    if (section === "font" || section === "share") setValues((v) => ({ ...v, ...s[section] }));
    else if (section && s.comments) setValues((v) => ({ ...v, ...(section === "block" ? { spam: fromComments(s.comments).spam } : { comment: fromComments(s.comments).comment, guest: fromComments(s.comments).guest }) }));
  });
  const set = (k: string, v: string) => { setValues((s) => ({ ...s, [k]: v })); setDirty(true); };
  const save = () => {
    const done = () => setDirty(false);
    if (!section) { done(); return; }
    saveSettingsThen(section === "font" ? { font: values } : section === "share" ? { share: values } : { comments: toComments(values, section) }, done, b.say);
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
