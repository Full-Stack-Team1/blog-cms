// 블로그 홈 관리 (#433·#434, button_action.md 10-6). 넓은 화면 블로그 홈의 영역(핫토픽 띠 · 인기글 · 이웃새글 · FOCUS) 순서와 보이기,
// 글 주제 목록(추가 · 이름 바꾸기 · 지우기 · 숨기기)을 정한다. 가져온 코드의 "주제 관리"(수다방 게시판 관리)를 바꿨다.
// 서버 GET·PUT /api/admin/home-layout(utils/home-layout.ts).
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { LoadFailed } from "@/screens/operator/components/load-failed";
import {
  type HomeLayout, type HomeSection, type PutTopic, type TopicGroup, SECTION_LABELS, TOPIC_GROUPS, TOPIC_GROUP_LABELS, TOPIC_NAME_MAX, TOPICS_MAX,
  loadAdminHomeLayout, saveHomeLayout,
} from "@/utils/home-layout";

/** 화면에서 고치는 주제 한 줄: key는 React용(처음 이름이나 새로 만든 표시). */
type DraftTopic = PutTopic & { key: string };
type Draft = { sections: HomeSection[]; topics: DraftTopic[] };
const toDraft = (l: HomeLayout): Draft => ({ sections: l.sections, topics: l.topics.map((t) => ({ ...t, was: t.name, key: t.name })) });
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);
let made = 0;

export default function ModeratorHomePage() {
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [adding, setAdding] = useState<Record<TopicGroup, string>>({ 1: "", 2: "", 3: "", 4: "" });
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadAdminHomeLayout().then((r) => {
      if (!r.ok) { setError(r.error); return; }
      setSaved(toDraft(r.data));
      setDraft(toDraft(r.data));
    });
  }, [again]);

  if (error) return <div className="px-6 pt-3 pb-6"><LoadFailed error={error} onRetry={() => { setError(null); setAgain((n) => n + 1); }} title="블로그 홈 배치를 불러오지 못했어요" /></div>;
  if (!saved || !draft) return <p className="py-6 text-center text-muted-foreground text-sm">불러오는 중이에요…</p>;

  const changed = !same(saved, draft);
  const visibleCount = draft.sections.filter((s) => s.visible).length;
  const move = (i: number, by: number) => {
    const next = [...draft.sections];
    const [row] = next.splice(i, 1);
    next.splice(i + by, 0, row);
    setDraft({ ...draft, sections: next });
  };
  const editTopic = (key: string, change: Partial<DraftTopic>) => setDraft({ ...draft, topics: draft.topics.map((t) => (t.key === key ? { ...t, ...change } : t)) });
  const removeTopic = (key: string) => setDraft({ ...draft, topics: draft.topics.filter((t) => t.key !== key) });
  const addTopic = (group: TopicGroup) => {
    const name = adding[group].trim();
    if (!name) return;
    if (draft.topics.some((t) => t.name.trim() === name)) { setStatus(`이미 있는 주제예요: ${name}`); return; }
    if (draft.topics.length >= TOPICS_MAX) { setStatus(`주제는 ${TOPICS_MAX}개까지 둘 수 있어요.`); return; }
    // 묶음 끝(그 묶음의 마지막 주제 바로 뒤)에 넣는다. 전체 순서는 묶음 순서를 따른다.
    const last = draft.topics.map((t) => t.group).lastIndexOf(group);
    const at = last >= 0 ? last + 1 : draft.topics.filter((t) => t.group < group).length;
    const next = [...draft.topics];
    next.splice(at, 0, { name, group, hidden: false, was: null, key: `new-${(made += 1)}` });
    setDraft({ ...draft, topics: next });
    setAdding({ ...adding, [group]: "" });
    setStatus(null);
  };
  const hiddenCount = draft.topics.filter((t) => t.hidden).length;
  const save = () => {
    setSaving(true);
    void saveHomeLayout({ sections: draft.sections, topics: draft.topics.map(({ key: _key, ...t }) => ({ ...t, name: t.name.trim() })) }).then((r) => {
      setSaving(false);
      if (!r.ok) { setStatus(r.error); return; }
      setSaved(toDraft(r.data));
      setDraft(toDraft(r.data));
      setStatus("저장했어요. 블로그 홈에는 1분 안에 보여요.");
    });
  };

  return (
    <div className="flex flex-col gap-5 px-6 pt-3 pb-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-extrabold text-xl">블로그 홈 관리</h2>
          <p className="mt-1 text-muted-foreground text-xs">
            넓은 화면 블로그 홈의 영역 순서와 보이기, 글 주제(추가 · 이름 바꾸기 · 지우기 · 숨기기)를 정해요. 영역은 상자째로 움직여서 서로 섞이지 않아요.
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

      <section aria-label="글 주제" className="flex flex-col gap-2">
        <h3 className="font-bold text-sm">
          글 주제 <span className="font-normal text-muted-foreground">{draft.topics.length}개 · 숨김 {hiddenCount}개</span>
        </h3>
        <p className="m-0 text-muted-foreground text-xs">
          이름을 고치면 그 주제로 쓴 글도 같이 바뀌어요. 숨긴 주제는 주제별 보기와 글쓰기 주제 고르기, 핫토픽에서 빠지고 그 주제로 검색하면 아무것도 나오지 않아요.
          글이 있는 주제는 지울 수 없으니 숨겨 주세요.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          {TOPIC_GROUPS.map((g) => (
            <div aria-label={`${TOPIC_GROUP_LABELS[g]} 주제`} className="flex flex-col gap-2 rounded-xl border bg-card p-3" key={g} role="group">
              <h4 className="m-0 font-semibold text-sm">{TOPIC_GROUP_LABELS[g]}</h4>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {draft.topics.filter((t) => t.group === g).map((t) => (
                  <li className="flex items-center gap-2" key={t.key}>
                    <Input
                      aria-label={`${t.was ?? "새 주제"} 이름`}
                      className={`h-8 flex-1 ${t.hidden ? "text-muted-foreground line-through" : ""}`}
                      maxLength={TOPIC_NAME_MAX}
                      onChange={(e) => editTopic(t.key, { name: e.target.value })}
                      value={t.name}
                    />
                    {t.was === null ? <Badge variant="secondary">새 주제</Badge> : t.was !== t.name.trim() ? <Badge variant="outline">이름 바꿈</Badge> : null}
                    <label className="flex shrink-0 flex-row items-center gap-1 whitespace-nowrap text-xs">
                      <Switch aria-label={`${t.name} 숨김`} checked={t.hidden} onCheckedChange={(on) => editTopic(t.key, { hidden: on })} />
                      숨김
                    </label>
                    <Button aria-label={`${t.name} 지우기`} disabled={draft.topics.length === 1} onClick={() => removeTopic(t.key)} size="icon" variant="ghost"><X /></Button>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Input
                  aria-label={`${TOPIC_GROUP_LABELS[g]} 새 주제`}
                  className="h-8 flex-1"
                  maxLength={TOPIC_NAME_MAX}
                  onChange={(e) => setAdding({ ...adding, [g]: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTopic(g); } }}
                  placeholder="새 주제 이름"
                  value={adding[g]}
                />
                <Button disabled={!adding[g].trim()} onClick={() => addTopic(g)} size="sm" variant="outline">추가</Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
