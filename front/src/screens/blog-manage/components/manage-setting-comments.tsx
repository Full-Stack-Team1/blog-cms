// 댓글·방명록 설정 (Tistory /manage/setting/comments, measured 2026-11-20): who may comment, guestbook on/off and who may write,
// 스팸 댓글 휴지통 보내기, and 스팸필터: four columns (IP · 사이트 · 본문 · 이름) each with an input + "+" and its list.
// 스팸 댓글 휴지통 보내기 and 방명록 작성 (허용 + 누가: 전체공개·이웃·서로이웃, 비허용 = none) are saved on the server
// (PATCH /api/blog/settings { comments: { spamToTrash, guestbookAudience } }, #329, 2026-12-11). 스팸필터 4칸은
// GET·PUT /api/blog/spam-filters(#375)로 읽고 통째로 저장한다(#398). 설정 → 차단 설정의 차단할 단어·사용자와 같은 본문·이름 칸이다.
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { icon } from "@/ui/theme";
import { COMMENT_SETTING } from "@/dummy/blog-manage";
import { useBlogCtx } from "@/contexts/blog-context";
import { saveSettingsThen, useBlogSettings, type CommentAudience } from "@/utils/blog-settings";
import { saveSpamFilters, useSpamFilters } from "@/utils/spam-filters";
import { ManageHead } from "./manage-head";
import { ManageSave } from "./manage-save";
import { ManageSelect } from "./manage-select";

/** Who may write in the 방명록 when it is 허용 (the same three as 설정 → 안부글 쓰기). */
const WHO: [string, CommentAudience][] = [["전체공개", "public"], ["이웃", "neighbor"], ["서로이웃", "mutual"]];
const WHO_LABELS = WHO.map(([l]) => l);
const whoLabel = (a: CommentAudience) => WHO.find(([, v]) => v === a)?.[0] ?? WHO[0][0];
const guestbookAudience = (allow: string, who: string): CommentAudience => (allow === "비허용" ? "none" : WHO.find(([l]) => l === who)?.[1] ?? "public");
const ALLOW = ["허용", "비허용"] as const;
const USE = ["사용합니다.", "사용하지 않습니다."] as const;
const FILTERS = [
  { key: "ip", title: "IP 필터링", place: "IP를 입력해주세요", empty: "아직 등록된 IP가 없습니다." },
  { key: "site", title: "사이트 필터링", place: "URL을 입력해주세요", empty: "아직 등록된 사이트가 없습니다." },
  { key: "body", title: "본문 필터링", place: "본문을 입력해주세요", empty: "아직 등록된 단어가 없습니다." },
  { key: "name", title: "이름 필터링", place: "이름을 입력해주세요", empty: "아직 등록된 단어가 없습니다." },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

export function ManageSettingComments() {
  const { b } = useBlogCtx();
  const [v, setV] = useState({ ...COMMENT_SETTING });
  useBlogSettings((s) => {
    if (!s.comments) return;
    const g = s.comments.guestbookAudience;
    setV((x) => ({ ...x, spamToTrash: s.comments.spamToTrash ? USE[0] : USE[1], guestbook: g === "none" ? "비허용" : "허용", guestbookWho: g === "none" ? x.guestbookWho : whoLabel(g) }));
  });
  const [dirty, setDirty] = useState({ who: false, spam: false, filter: false });
  const [lists, setLists] = useState<Record<FilterKey, string[]>>({ ip: [], site: [], body: [], name: [] });
  const [inputs, setInputs] = useState<Record<FilterKey, string>>({ ip: "", site: "", body: "", name: "" });
  useSpamFilters(setLists);
  const saveFilters = () =>
    void saveSpamFilters(lists).then((err) => {
      if (err) { b.say(err); return; }
      setDirty((d) => ({ ...d, filter: false }));
      b.say("스팸필터를 저장했어요.");
    });
  const set = (k: keyof typeof v, value: string, group: keyof typeof dirty) => { setV((s) => ({ ...s, [k]: value })); setDirty((d) => ({ ...d, [group]: true })); };
  const add = (k: FilterKey) => {
    const text = inputs[k].trim();
    if (!text || lists[k].some((x) => x.toLowerCase() === text.toLowerCase())) return;
    setLists((l) => ({ ...l, [k]: [...l[k], text] }));
    setInputs((i) => ({ ...i, [k]: "" }));
    setDirty((d) => ({ ...d, filter: true }));
  };
  return (
    <section className="bm-page">
      <ManageHead title="댓글·방명록 설정" />
      <div className="bm-box">
        {/* 댓글 작성 "로그인한 사용자만 · 비로그인 사용자도"는 뺐다: 로그인해야 블로그를 볼 수 있어 의미가 없다(2026-12-09 배분, 공동규칙 4절).
            누가 댓글을 쓸 수 있는지는 설정 → 댓글·안부글 권한의 "댓글 쓰기"(commentAudience)에서 정한다. */}
        <div className="bm-form">
          <div className="bm-sentence">방명록 작성을 <ManageSelect label="방명록 허용" value={v.guestbook} options={ALLOW} onChange={(x) => set("guestbook", x, "who")} /> 합니다.</div>
          {v.guestbook === "허용" && <div className="bm-sentence is-sub">방명록 작성은 <ManageSelect label="방명록 작성 권한" value={v.guestbookWho} options={WHO_LABELS} onChange={(x) => set("guestbookWho", x, "who")} /> 가능합니다.</div>}
        </div>
        <ManageSave dirty={dirty.who} onSave={() => saveSettingsThen({ comments: { guestbookAudience: guestbookAudience(v.guestbook, v.guestbookWho) } }, () => setDirty((d) => ({ ...d, who: false })), b.say)} />
      </div>

      <ManageHead title="스팸 댓글 휴지통 보내기" />
      <div className="bm-box">
        <div className="bm-form">
          <div className="bm-sentence">스팸 댓글 휴지통 보내기를 <ManageSelect label="스팸 댓글 휴지통 보내기" value={v.spamToTrash} options={USE} onChange={(x) => set("spamToTrash", x, "spam")} /></div>
          <small>이 기능을 사용하면 스팸 댓글을 자동으로 댓글 휴지통으로 보냅니다. 댓글 휴지통 속 댓글은 블로그 관리자가 직접 삭제 혹은 복구할 수 있습니다.</small>
        </div>
        <ManageSave dirty={dirty.spam} onSave={() => saveSettingsThen({ comments: { spamToTrash: v.spamToTrash === USE[0] } }, () => setDirty((d) => ({ ...d, spam: false })), b.say)} />
      </div>

      <ManageHead title="스팸필터" />
      <div className="bm-box">
        <div className="bm-form">
          <small>아래 필터에 포함된 내용이 댓글/방명록에 입력되면 표시를 제한하고 휴지통으로 보냅니다.</small>
          <div className="bm-filters">
            {FILTERS.map((f) => (
              <div key={f.key} className="bm-filter">
                <b>{f.title}</b>
                <form className="bm-filter-input" onSubmit={(e) => { e.preventDefault(); add(f.key); }}>
                  <input value={inputs[f.key]} placeholder={f.place} aria-label={f.title} onChange={(e) => setInputs((i) => ({ ...i, [f.key]: e.target.value }))} />
                  <button type="submit" aria-label={`${f.title} 추가`}><Plus size={icon.md} aria-hidden /></button>
                </form>
                <ul className="bm-filter-list">
                  {lists[f.key].length === 0 ? <li className="is-empty">{f.empty}</li> : lists[f.key].map((t) => (
                    <li key={t}>{t}<button type="button" aria-label={`${t} 빼기`} onClick={() => { setLists((l) => ({ ...l, [f.key]: l[f.key].filter((x) => x !== t) })); setDirty((d) => ({ ...d, filter: true })); }}><X size={icon.sm} aria-hidden /></button></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <ManageSave dirty={dirty.filter} onSave={saveFilters} />
      </div>
    </section>
  );
}
