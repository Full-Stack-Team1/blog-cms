// 서식 불러오기 (A18, 정민성 시나리오 2026-12-12 · 팀장 결정 2026-12-13): 관리 > 서식 관리에 저장한 서식을 골라 지금 글에
// 제목·본문을 복사한다. 서식은 그대로 남고, 지금 글이 비어 있지 않으면 바꿀지 먼저 묻는다.
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";
import { icon } from "@/ui/theme";
import type { PostEditorState } from "@/hooks/use-post-editor";
import { blogHref } from "@/utils/blog-routes";
import { type DraftItem, loadTemplates, readTemplate } from "@/utils/drafts";
import { toBlocks } from "@/utils/editor-doc";

const savedLabel = (at: string) => new Date(at).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export function TemplateList({ s }: { s: PostEditorState }) {
  const [list, setList] = useState<DraftItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadTemplates().then((r) => {
      if (!live) return;
      if ("error" in r) setError(r.error);
      else setList(r);
    });
    return () => { live = false; };
  }, []);
  const hasContent = !!s.title.trim() || s.blocks.some((b) => b.type !== "text" || b.text.trim());
  const use = (t: DraftItem) => {
    if (hasContent && !window.confirm("지금 쓴 내용을 서식으로 바꿀까요? 지금 내용은 사라져요.")) return;
    void readTemplate(t.id).then((d) => {
      if (!d) { s.say("서식을 불러오지 못했어요."); return; }
      s.load(d.title, toBlocks(d.doc));
      s.setPopup(null);
      s.say(`서식 "${t.title || "제목 없음"}"을 불러왔어요.`);
    });
  };
  return (
    <div className="pe-temp" role="dialog" aria-modal aria-label="서식 불러오기">
      <div className="pe-temp-dim" onClick={() => s.setPopup(null)} />
      <div className="pe-temp-box">
        <div className="pe-temp-head">
          <strong>서식 불러오기</strong>
          <span>총<b>{list?.length ?? 0}</b>개</span>
        </div>
        {error ? <p className="pe-temp-empty">{error}</p> : list === null ? <p className="pe-temp-empty">불러오는 중이에요…</p> : list.length ? (
          <ul className="pe-temp-list">
            {list.map((t) => (
              <li key={t.id}>
                <button type="button" className="pe-temp-item" onClick={() => use(t)}><b>{t.title || "제목 없음"}</b><small>{savedLabel(t.savedAt)}</small><span>불러오기</span></button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pe-temp-empty">서식은 자주 쓰는 글 틀이에요. 한 번 만들어 두면 새 글에 제목과 본문을 그대로 불러올 수 있어요.<br />저장한 서식이 없어요. <Link to={`${blogHref.write}?type=template`} onClick={() => s.setPopup(null)}>서식 만들기</Link></p>
        )}
        <button type="button" className="pe-temp-close" aria-label="팝업닫기" onClick={() => s.setPopup(null)}><X size={icon.xl} /></button>
      </div>
    </div>
  );
}
