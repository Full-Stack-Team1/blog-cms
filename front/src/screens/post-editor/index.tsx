// Write screen: the Naver blog editor's layout, sizes and behaviour as measured (2026-11-19).
// [발행] saves the post on the server (draft, then publish) and opens it; the other buttons only change screen state.
// What to connect next: button_action.md.
import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { usePostEditor, type Published } from "@/hooks/use-post-editor";
import type { Block } from "@/utils/post-editor-config";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { publishPost } from "@/utils/server-data";
import { useTheme } from "@/contexts/theme";
import { usePhoneLayout } from "@/hooks/use-phone-layout";
import { MobileTopBar } from "./components/mobile-top-bar";
import { MobileToolBar } from "./components/mobile-tool-bar";
import { MobilePublishSheet } from "./components/mobile-publish-sheet";
import { PostView } from "./components/post-view";
import { EditorTopBar } from "./components/editor-top-bar";
import { DocumentToolbar } from "./components/document-toolbar";
import { PropertyToolbar } from "./components/property-toolbar";
import { SpellcheckBar } from "./components/spellcheck-bar";
import { EditorCanvas } from "./components/editor-canvas";
import { EditorUtils } from "./components/editor-utils";
import { PublishLayer } from "./components/publish-layer";
import { TempSaveList } from "./components/temp-save-list";
import { FilePopup } from "./components/file-popup";
import { PlacePopup } from "./components/place-popup";
import { PhotoEditorOverlay } from "./components/photo-editor-overlay";
import { OglinkLayer } from "./components/oglink-layer";

/** How long a "not connected yet" notice stays. */
const NOTICE_MS = 2600;

/** Lines of a block's text (the editable box keeps HTML; tags and entities are read as the browser shows them). */
function lines(html: string): string[] {
  const box = document.createElement("div");
  box.innerHTML = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n");
  return (box.textContent ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
}

/** The editor's blocks as the server's TipTap document: one paragraph per line of text, quotation and code. */
export function toDoc(blocks: Block[]) {
  const content = blocks
    .filter((b) => b.type === "text" || b.type === "quotation" || b.type === "code")
    .flatMap((b) => lines(b.text))
    .map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }));
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

export default function PostEditor({ author = "나" }: { author?: string }) {
  const editor = usePostEditor();
  const navigate = useNavigate();
  // 발행 goes to the server unless this is the dummy-only dev mode.
  const s = useMemo(() => usesLocalAuth() ? editor : {
    ...editor,
    publish: (p: Omit<Published, "at">) => {
      const title = editor.title.trim();
      if (!title) { editor.say("제목을 입력해 주세요."); return; }
      editor.say("발행하는 중이에요…");
      void publishPost(title, toDoc(editor.blocks), p.visibility === "public" ? "public" : "private", p.tags).then((r) => {
        if ("error" in r) { editor.say(r.error); return; }
        navigate(blogHref.post(r.id), { replace: true });
      });
    },
  }, [editor, navigate]);
  const { notice, say } = s;
  // Same light/dark setting as the other 다이어리 screens, saved with the account (⋮ menu).
  const [dark, setDark] = useTheme();
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => say(""), NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice, say]);
  // Esc closes the open list or layer first, like the measured editor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { s.setMenu(null); s.setPopup(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s]);

  // Phones get the blog app's arrangement (top 취소·카테고리·등록, bottom tool bar); PC keeps the editor's.
  const layout = usePhoneLayout();
  const phone = layout === true;
  // Hidden until the width is known, so phones never flash the PC editor.
  const root = `pe${phone ? " is-phone" : ""}${layout === null ? " is-measuring" : ""}`;

  // After 발행: the post as readers see it, with 수정하기 back to the editor.
  if (s.published) {
    return (
      <div className={root}>
        <PostView s={s} author={author} dark={dark} onDark={setDark} />
        {notice && <p className="pe-notice" role="status">{notice}</p>}
      </div>
    );
  }

  return (
    <div className={root} data-view={s.view}>
      {phone ? <MobileTopBar s={s} /> : <EditorTopBar s={s} dark={dark} onDark={setDark} />}
      {s.spellcheck ? <SpellcheckBar s={s} /> : !phone && (
        <header className="pe-header">
          <DocumentToolbar s={s} />
          <PropertyToolbar s={s} />
        </header>
      )}
      <div className="pe-body">
        <EditorCanvas s={s} phone={phone} />
      </div>
      {phone ? <MobileToolBar s={s} dark={dark} onDark={setDark} /> : <EditorUtils s={s} />}
      {s.popup === "publish" && (phone ? <MobilePublishSheet s={s} /> : <PublishLayer s={s} />)}
      {s.popup === "temp" && <TempSaveList s={s} />}
      {s.popup === "file" && <FilePopup s={s} />}
      {s.popup === "place" && <PlacePopup s={s} />}
      {s.popup === "photoEditor" && <PhotoEditorOverlay s={s} />}
      {s.popup === "oglink" && <OglinkLayer s={s} />}
      {notice && <p className="pe-notice" role="status">{notice}</p>}
    </div>
  );
}
