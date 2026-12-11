// 블로그 홈 관리 (#433, button_action.md 10-6). 넓은 화면 블로그 홈의 영역(핫토픽 띠 · 인기글 · 이웃새글 · FOCUS) 순서와 보이기,
// 숨길 글 주제를 정한다. 가져온 코드의 "주제 관리"(수다방 게시판 관리)를 바꿨다. 서버 GET·PUT /api/admin/home-layout(utils/home-layout.ts).
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/screens/operator/console/web/components/op/empty-state";
import { TOPICS } from "@/utils/post-editor-config";
import { type HomeLayout, SECTION_LABELS, loadAdminHomeLayout, saveHomeLayout } from "@/utils/home-layout";

const same = (a: HomeLayout, b: HomeLayout) => JSON.stringify(a) === JSON.stringify(b);

export default function ModeratorHomePage() {
  const [saved, setSaved] = useState<HomeLayout | null>(null);
  const [draft, setDraft] = useState<HomeLayout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadAdminHomeLayout().then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setSaved(r.data);
      setDraft(r.data);
    });
  }, []);

  if (error) return <div className="px-6 pt-3 pb-6"><EmptyState description={error} title="블로그 홈 배치를 불러오지 못했어요" /></div>;
  if (!saved || !draft) return <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;

  const changed = !same(saved, draft);
  const visibleCount = draft.sections.filter((s) => s.visible).length;
  const move = (i: number, by: number) => {
    const next = [...draft.sections];
    const [row] = next.splice(i, 1);
    next.splice(i + by, 0, row);
    setDraft({ ...draft, sections: next });
  };
  const toggleTopic = (t: string) =>
    setDraft({ ...draft, hiddenTopics: draft.hiddenTopics.includes(t) ? draft.hiddenTopics.filter((x) => x !== t) : [...draft.hiddenTopics, t] });
  const save = () => {
    setSaving(true);
    void saveHomeLayout(draft).then((r) => {
      setSaving(false);
      if (!r.ok) { setStatus(r.error); return; }
      setSaved(r.data);
      setDraft(r.data);
      setStatus("저장했어요. 블로그 홈에는 1분 안에 보여요.");
    });
  };

  return (
    <div className="flex flex-col gap-5 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold text-xl">블로그 홈 관리</h2>
          <p className="mt-1 text-muted-foreground text-xs">
            넓은 화면 블로그 홈의 영역 순서와 보이기, 숨길 글 주제를 정해요. 영역은 상자째로 움직여서 서로 섞이지 않아요.
          </p>
        </div>
        <div className="flex gap-2">
          <Button disabled={!changed || saving} onClick={() => { setDraft(saved); setStatus(null); }} size="sm" variant="outline">되돌리기</Button>
          <Button disabled={!changed || saving} onClick={save} size="sm">{saving ? "저장하는 중…" : "저장"}</Button>
        </div>
      </div>
      {status ? <p className="m-0 rounded-md border bg-muted/40 px-3 py-2 text-sm" role="status">{status}</p> : null}

      <section aria-label="영역 순서" className="flex flex-col gap-2">
        <h3 className="font-bold text-sm">영역 순서 (위에서부터)</h3>
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {draft.sections.map((s, i) => (
            <li className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2" key={s.key}>
              <span className="w-6 text-center font-bold text-sm">{i + 1}</span>
              <span className={`min-w-0 flex-1 font-semibold text-sm ${s.visible ? "" : "text-muted-foreground line-through"}`}>{SECTION_LABELS[s.key]}</span>
              {!s.visible && <Badge variant="secondary">숨김</Badge>}
              <Button aria-label={`${SECTION_LABELS[s.key]} 위로`} disabled={i === 0} onClick={() => move(i, -1)} size="icon" variant="ghost"><ArrowUp /></Button>
              <Button aria-label={`${SECTION_LABELS[s.key]} 아래로`} disabled={i === draft.sections.length - 1} onClick={() => move(i, 1)} size="icon" variant="ghost"><ArrowDown /></Button>
              <label className="flex shrink-0 flex-row items-center gap-2 whitespace-nowrap text-xs">
                보이기
                <Switch
                  aria-label={`${SECTION_LABELS[s.key]} 보이기`}
                  checked={s.visible}
                  disabled={s.visible && visibleCount === 1}
                  onCheckedChange={(on) => setDraft({ ...draft, sections: draft.sections.map((x) => (x.key === s.key ? { ...x, visible: on } : x)) })}
                />
              </label>
            </li>
          ))}
        </ol>
        <p className="m-0 text-muted-foreground text-xs">핫토픽 띠가 맨 위면 화면 너비 회색 띠로, 다른 자리면 왼쪽 칸 안의 상자로 보여요. 한 영역은 보여야 해요.</p>
      </section>

      <section aria-label="주제 숨기기" className="flex flex-col gap-2">
        <h3 className="font-bold text-sm">주제 숨기기 <span className="font-normal text-muted-foreground">숨긴 주제 {draft.hiddenTopics.length}개</span></h3>
        <p className="m-0 text-muted-foreground text-xs">
          누르면 숨김·보임이 바뀌어요. 숨긴 주제는 주제별 보기와 글쓰기 주제 고르기, 핫토픽에서 빠지고 그 주제로 검색하면 아무것도 나오지 않아요. 이미 쓴 글은 그대로예요.
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="글 주제">
          {TOPICS.flat().map((t) => {
            const hidden = draft.hiddenTopics.includes(t);
            return (
              <button
                aria-pressed={hidden}
                className={`rounded-full border px-3 py-1 text-sm ${hidden ? "bg-muted text-muted-foreground line-through" : "bg-card"}`}
                key={t}
                onClick={() => toggleTopic(t)}
                type="button"
              >
                {t}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
