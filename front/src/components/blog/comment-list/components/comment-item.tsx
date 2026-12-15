// One comment (photo post 3·4): avatar, name, 깃발(신고)·⋮, text, date and time, [답글], [♡ n]. Replies are indented on a grey background.
import { useState } from "react";
import { EllipsisVertical, Flag, Heart } from "lucide-react";
import { icon } from "@/ui/theme";
import { ME, type BlogComment } from "@/dummy/blog";
import { ReportDialog } from "@/components/blog/report-dialog";
import { commentLikedOnServer, deleteComment, editComment, isServerId, likeComment, useServerData } from "@/utils/server-data";
import { usesLocalAuth } from "@/utils/local-auth";
import { dotDateTime } from "@/utils/blog-view";
import { useBlogCtx, useUser } from "@/contexts/blog-context";

/** onReply: [답글] on a top-level comment (sends parentId); replies and deleted comments have none (one level of replies, 8-3). */
export function CommentItem({ c, reply = false, onReply }: { c: BlogComment; reply?: boolean; onReply?: () => void }) {
  const { b } = useBlogCtx();
  const u = useUser(c.userId);
  useServerData();
  const [localLiked, setLocalLiked] = useState(false);
  // ⋮ (8-3): my comment → 수정·삭제, someone else's → 신고. Real comments go to the server (PATCH·DELETE /api/comments/:id).
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const real = isServerId(c.id);
  const mine = c.userId === ME;
  const gone = c.text === "삭제된 댓글이에요.";
  const nobody = c.userId === "";
  // A real comment: the server keeps the ♡ (#262) and c.likes is its whole count. Example comments stay in this tab.
  const onServer = real && !usesLocalAuth();
  const liked = onServer ? commentLikedOnServer(c.id) : localLiked;
  const likes = onServer ? c.likes : c.likes + (liked ? 1 : 0);
  const toggleLike = () => {
    if (!onServer) { setLocalLiked(!localLiked); return; }
    if (gone) { b.say("삭제된 댓글이에요."); return; }
    void likeComment(c.id, !liked).then((err) => { if (err) b.say(err); });
  };
  const save = () => {
    if (editing === null || !editing.trim()) return;
    void editComment(c.postId, c.id, editing.trim()).then((err) => { if (err) b.say(err); else setEditing(null); });
  };
  const remove = () => {
    setMenu(false);
    if (!window.confirm("댓글을 삭제할까요?")) return;
    void deleteComment(c.postId, c.id).then((err) => b.say(err ?? "댓글을 삭제했어요."));
  };
  // A deleted comment (the server gives no author): the line only, no name, photo, ⋮, [답글] or ♡.
  if (gone && nobody) {
    return (
      <li className={`bl-comment is-gone${reply ? " is-reply" : ""}`}>
        <div className="bl-comment-body">
          <p className="bl-comment-text">{c.text}</p>
          <time className="bl-comment-time" dateTime={c.at}>{dotDateTime(c.at)}</time>
        </div>
      </li>
    );
  }
  return (
    <li className={`bl-comment${reply ? " is-reply" : ""}`}>
      <img className="bl-avatar is-comment" src={u.avatar} alt="" loading="lazy" />
      <div className="bl-comment-body">
        <div className="bl-comment-head">
          <b>{u.name}</b>
          <span className="bl-comment-tools">
            {/* 남의 댓글은 ⋮ 옆 깃발로 바로 신고한다(팀장 2026-12-16). */}
            {!mine && !gone && (
              <button type="button" className="bl-icon-button" title="신고" aria-label={`${u.name} 댓글 신고`} onClick={() => { setMenu(false); if (real) setReport(true); else b.say("예시 댓글이에요."); }}>
                <Flag size={icon.md} aria-hidden />
              </button>
            )}
            <button type="button" className="bl-icon-button" aria-label={`${u.name} 댓글 메뉴`} aria-expanded={menu} onClick={() => (real && !gone ? setMenu((o) => !o) : b.say(gone ? "삭제된 댓글이에요." : "예시 댓글이에요."))}>
              <EllipsisVertical size={icon.lg} aria-hidden />
            </button>
          </span>
        </div>
        {menu && (
          <ul className="bl-comment-menu" role="menu">
            {mine ? (
              <>
                <li role="none"><button type="button" role="menuitem" onClick={() => { setMenu(false); setEditing(c.text); }}>수정</button></li>
                <li role="none"><button type="button" role="menuitem" className="is-danger" onClick={remove}>삭제</button></li>
              </>
            ) : (
              <li role="none"><button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); setReport(true); }}>신고</button></li>
            )}
          </ul>
        )}
        {report && <ReportDialog target="comment" targetId={c.id} onClose={() => setReport(false)} />}
        {editing !== null ? (
          <div className="bl-comment-edit">
            <textarea value={editing} aria-label="댓글 고치기" rows={2} onChange={(e) => setEditing(e.target.value)} />
            <button type="button" className="bl-chip" onClick={() => setEditing(null)}>취소</button>
            <button type="button" className="bl-chip is-on" onClick={save}>저장</button>
          </div>
        ) : <p className="bl-comment-text">{c.text}</p>}
        <time className="bl-comment-time" dateTime={c.at}>{dotDateTime(c.at)}</time>
        <div className="bl-comment-actions">
          {onReply && !reply && !gone && <button type="button" className="bl-chip is-faint" onClick={onReply}>답글</button>}
          <button type="button" className={`bl-chip${liked ? " is-on" : ""}`} aria-pressed={liked} aria-label={`공감 ${likes}`} onClick={toggleLike}>
            <Heart size={icon.md} aria-hidden fill={liked ? "currentColor" : "none"} /> {likes}
          </button>
        </div>
      </div>
    </li>
  );
}
