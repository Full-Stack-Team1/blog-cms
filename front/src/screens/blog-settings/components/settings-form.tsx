// A 설정 page made of rows (기본 서체 · 방문집계 보호 · 콘텐츠 공유 · 차단 설정 · 댓글·안부글 권한): each row is a picker or a text box.
// 기본 서체 and 콘텐츠 공유 are saved in the blog settings (PATCH /api/blog/settings { font } / { share }, button_action.md 8-15);
// 차단 설정의 스팸 차단과 댓글·안부글 권한의 댓글 쓰기·안부글 쓰기는 { comments } (#329, 안부글 = 방명록 guestbookAudience 2026-12-11).
// 차단할 단어·사용자는 스팸 필터의 본문·이름 칸(GET·PUT /api/blog/spam-filters, #398): 쉼표로 나눠 저장하고, IP·사이트 칸은
// 지금 값 그대로 같이 보낸다(PUT은 네 칸 통째). 두 저장이 다 되면 "저장했어요.", 하나라도 막히면 서버 문구.
import { fontLabel } from "@/utils/post-editor-config";
import { useRef, useState } from "react";
import type { SettingForm } from "@/dummy/blog-settings";
import { useBlogCtx } from "@/contexts/blog-context";
import { SAVED, saveBlogSettings, saveSettingsThen, useBlogSettings, type CommentSettings } from "@/utils/blog-settings";
import { EMPTY_FILTERS, joinList, saveSpamFilters, splitList, useSpamFilters, type SpamFilters } from "@/utils/spam-filters";
import { usesLocalAuth } from "@/utils/local-auth";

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
  // 차단 설정: 지금 저장된 네 칸(IP·사이트는 이 화면에 없지만 PUT에 같이 보낸다).
  const filters = useRef<SpamFilters>(EMPTY_FILTERS);
  useSpamFilters((f) => {
    if (section !== "block") return;
    filters.current = f;
    setValues((v) => ({ ...v, words: joinList(f.body), ids: joinList(f.name) }));
  });
  const set = (k: string, v: string) => { setValues((s) => ({ ...s, [k]: v })); setDirty(true); };
  const saveBlock = async () => {
    const next = { ...filters.current, body: splitList(values.words ?? ""), name: splitList(values.ids ?? "") };
    const [a, c] = await Promise.all([saveBlogSettings({ comments: toComments(values, "block") }), saveSpamFilters(next)]);
    const err = a ?? c;
    if (err) { b.say(err); return; }
    filters.current = next;
    setValues((v) => ({ ...v, words: joinList(next.body), ids: joinList(next.name) }));
    setDirty(false);
    b.say(SAVED);
  };
  const save = () => {
    const done = () => setDirty(false);
    if (!section) { done(); return; }
    if (section === "block" && !usesLocalAuth()) { void saveBlock(); return; }
    saveSettingsThen(section === "font" ? { font: values } : section === "share" ? { share: values } : { comments: toComments(values, section) }, done, b.say);
  };
  return (
    <section className="bs-page">
      <SettingsHead title={form.title} />
      {form.rows.map((r) => (
        <SettingsRow key={r.key} label={r.label} help={r.help}>
          {r.kind === "select"
            ? <select className="bs-select" aria-label={r.label} value={values[r.key]} onChange={(e) => set(r.key, e.target.value)}>{r.options.map((o) => <option key={o} value={o}>{fontLabel(o)}</option>)}</select>
            : <textarea className="bs-input" aria-label={r.label} rows={r.rows ?? 2} value={values[r.key]} onChange={(e) => set(r.key, e.target.value)} />}
        </SettingsRow>
      ))}
      <SettingsSave local={!section} dirty={dirty} onSave={save} />
    </section>
  );
}
