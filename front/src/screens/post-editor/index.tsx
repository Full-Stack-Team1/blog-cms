// Write screen: the Naver blog editor's layout, sizes and behaviour as measured (2026-11-19).
// [발행] saves the post on the server (draft, then publish) and opens it; the other buttons only change screen state.
// What to connect next: button_action.md.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isImageFile, NEW_POST_START, NO_CATEGORY, NO_TOPIC, NOT_IMAGE, tagsText, usePostEditor, type PublishOptions, type PublishStart, type Published } from "@/hooks/use-post-editor";
import { newBlock, type Block } from "@/utils/post-editor-config";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { currentDraft, draftPublished, forgetDraft, loadDrafts, openDraft, saveDraft } from "@/utils/drafts";
import { categoryIdOf, categoryLabel, loadForEdit, publishPost, updatePost, uploadFile, uploadPhoto, type EditablePost } from "@/utils/server-data";
import { useTheme } from "@/contexts/theme";
import { usePhoneLayout } from "@/hooks/use-phone-layout";
import { usePageTitle } from "@/hooks/use-page-title";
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

/** Shown for an edited post's category before my category list has loaded; 발행 then keeps the post's own category. */
const KEPT_CATEGORY = "기존 카테고리";
/** 공개 설정 values the server takes now. 이웃·서로이웃 wait for #245 (feat/backend-post); until then they are saved private. */
const SENT_VISIBILITY: readonly string[] = ["public", "private"];
/** 주제: the picked name, or null when none is picked (탐색 narrows search by it). */
const sentTopic = (topic: string) => (topic === NO_TOPIC ? null : topic);
/** How long a "not connected yet" notice stays. */
const NOTICE_MS = 2600;

/** Lines of a block's text (the editable box keeps HTML; tags and entities are read as the browser shows them). */
function lines(html: string): string[] {
  const box = document.createElement("div");
  box.innerHTML = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n");
  return (box.textContent ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
}

/** A photo block shows /api/media/<id> once it is uploaded; the document keeps it as photo:<id>. */
const MEDIA = "/api/media/";

/** The editor's blocks as the server's TipTap document: one paragraph per line of text, quotation and code; uploaded photos and files as image and file nodes. */
type DocOut = { type: string; attrs?: { src: string; name?: string; size?: number }; content?: { type: string; text: string }[] };
export function toDoc(blocks: Block[]): { type: string; content: DocOut[] } {
  const content = blocks.flatMap((b): DocOut[] => {
    if (b.type === "image") return b.src.startsWith(MEDIA) ? [{ type: "image", attrs: { src: `photo:${b.src.slice(MEDIA.length)}` } }] : [];
    if (b.type === "file") return b.src.startsWith("file:") ? [{ type: "file", attrs: { src: b.src, name: b.sub, size: b.size ?? 0 } }] : [];
    if (b.type !== "text" && b.type !== "quotation" && b.type !== "code") return [];
    return lines(b.text).map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }));
  });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

type DocNode = { type: string; text?: string; attrs?: { src?: string; name?: string; size?: number }; content?: DocNode[] };
/** A saved document back into editor blocks (the text boxes hold plain text): one text block per paragraph, photos their own block. */
function toBlocks(doc: DocNode): Block[] {
  const plain = (n: DocNode): string => n.text ?? (n.content ?? []).map(plain).join("");
  return (doc.content ?? []).flatMap((n): Block[] => {
    const src = n.attrs?.src;
    if (n.type === "image" && src?.startsWith("photo:")) return [{ ...newBlock("image"), src: `${MEDIA}${src.slice(6)}` }];
    if (n.type === "file" && src?.startsWith("file:")) return [{ ...newBlock("file"), src, sub: n.attrs?.name ?? "파일", size: n.attrs?.size ?? 0 }];
    const text = plain(n);
    return text.trim() ? [{ ...newBlock("text"), text }] : [];
  });
}

export default function PostEditor({ author = "나" }: { author?: string }) {
  const editor = usePostEditor();
  const navigate = useNavigate();
  // 수정하기 (?edit=<id>): the saved post fills the editor, and 발행 saves it with PATCH.
  const editId = useSearchParams()[0].get("edit");
  const editing = useRef<EditablePost | null>(null);
  // The 발행 window starts from the saved post's 공개 설정·태그·카테고리, else 발행 would turn it private and drop its tags.
  // State, not a ref: the post arrives after the first render.
  const [editStart, setEditStart] = useState<{ visibility: string; tags: string; categoryId: string | null; options: PublishOptions; topic: string | null } | null>(null);
  // The category name is looked up when the window opens: my category list may arrive after the post.
  const publishStart: PublishStart = editStart
    ? { visibility: editStart.visibility, tags: editStart.tags, category: editStart.categoryId ? categoryLabel(editStart.categoryId) || KEPT_CATEGORY : NO_CATEGORY, options: editStart.options, topic: editStart.topic ?? NO_TOPIC }
    : NEW_POST_START;
  // What the 발행 window last showed: closing and reopening it (or 취소 on the phone) keeps the choices made.
  const [kept, setKept] = useState<PublishStart | null>(null);
  const windowStart = kept ?? publishStart;
  // load and say are new functions each render; the post is read once per ?edit= id.
  const fill = useRef(editor);
  fill.current = editor;
  useEffect(() => {
    if (!editId || usesLocalAuth()) return;
    const { load, say: tell } = fill.current;
    let live = true;
    void loadForEdit(editId).then((post) => {
      if (!live) return;
      if (!post) { tell("고칠 글을 불러오지 못했어요."); return; }
      editing.current = post;
      setEditStart({ visibility: post.visibility, tags: tagsText(post.tags), categoryId: post.categoryId, options: post.options, topic: post.topic });
      setKept(null);
      load(post.title, toBlocks(post.doc));
      if (post.adminLocked) tell("관리자가 비공개로 바꾼 글이에요. 비공개로만 저장할 수 있어요.");
    });
    return () => { live = false; };
  }, [editId]);
  // 임시저장: a new editor starts without a draft and shows how many are saved (GET /api/posts/drafts/count).
  useEffect(() => {
    if (usesLocalAuth()) return;
    forgetDraft();
    void loadDrafts();
  }, []);
  // 발행 goes to the server unless this is the dummy-only dev mode.
  const s = useMemo(() => usesLocalAuth() ? editor : {
    ...editor,
    // Photos go up to the server first (POST /api/media/images) and show from there.
    addImages: (files: FileList | null) => {
      for (const f of files ? [...files] : []) {
        if (!isImageFile(f)) { editor.say(NOT_IMAGE); continue; }
        void uploadPhoto(f).then((r) => {
          if ("error" in r) { editor.say(r.error); return; }
          editor.insert("image", "default", { src: `/api/media/${r.id}`, sub: f.name });
        });
      }
    },
    // 사진 교체 uploads the new photo too, or 발행 would drop it (only /api/media/ photos are saved).
    replaceImage: (id: string, f: File) => {
      if (!isImageFile(f)) { editor.say(NOT_IMAGE); return; }
      void uploadPhoto(f).then((r) => {
        if ("error" in r) { editor.say(r.error); return; }
        editor.update(id, { src: `/api/media/${r.id}`, sub: f.name });
      });
    },
    // Files go up first too (POST /api/media/files); the block keeps file:<id> and the name.
    addFile: (f: File) => {
      editor.say("파일을 올리는 중이에요…");
      void uploadFile(f).then((r) => {
        if ("error" in r) { editor.say(r.error); return; }
        editor.insert("file", "default", { src: `file:${r.id}`, sub: r.fileName, size: r.bytes });
        editor.say("파일을 첨부했어요.");
      });
    },
    saveDraft: () => {
      if (editId) { editor.say("발행한 글은 [발행]으로 고쳐 저장해 주세요."); return; }
      void saveDraft(editor.title.trim(), toDoc(editor.blocks)).then((err) => editor.say(err ?? "임시저장했어요."));
    },
    openDraft: (id: string) => {
      void openDraft(id).then((d) => {
        if (!d) { editor.say("임시저장 글을 불러오지 못했어요."); return; }
        editor.load(d.title, toBlocks(d.doc));
        editor.setPopup(null);
        editor.say("임시저장 글을 불러왔어요.");
      });
    },
    publish: (p: Omit<Published, "at">) => {
      const title = editor.title.trim();
      if (!title) { editor.say("제목을 입력해 주세요."); return; }
      // 전체·비공개 go as they are; anything else is kept private (see SENT_VISIBILITY).
      const visibility = SENT_VISIBILITY.includes(p.visibility) ? p.visibility : "private";
      const doc = toDoc(editor.blocks);
      const saved = editing.current;
      // An edited post whose category was left as it started keeps its own id, whatever name the window showed.
      const categoryId = editId && saved && p.category === publishStart.category ? saved.categoryId : categoryIdOf(p.category);
      if (editId && saved) {
        editor.say("고친 글을 저장하는 중이에요…");
        void updatePost(editId, saved.revision, title, doc, { visibility, tags: p.tags, categoryId, options: p.options, topic: sentTopic(p.topic) }).then((err) => {
          if (err) { editor.say(err); return; }
          navigate(blogHref.post(editId), { replace: true });
        });
        return;
      }
      editor.say("발행하는 중이에요…");
      void publishPost(title, doc, { visibility, tags: p.tags, categoryId, options: p.options, topic: sentTopic(p.topic) }, currentDraft()).then((r) => {
        if ("error" in r) { editor.say(r.error); return; }
        void draftPublished();
        navigate(blogHref.post(r.id), { replace: true });
      });
    },
  }, [editor, navigate, editId, publishStart.category]);
  const { notice, say } = s;
  // Same light/dark setting as the other 다이어리 screens, saved with the account (⋮ menu).
  const [dark, setDark] = useTheme();
  usePageTitle("글쓰기");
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
      {phone ? <MobileTopBar s={s} start={windowStart} onKeep={setKept} /> : <EditorTopBar s={s} dark={dark} onDark={setDark} />}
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
      {s.popup === "publish" && (phone ? <MobilePublishSheet s={s} start={windowStart} onKeep={setKept} /> : <PublishLayer s={s} start={windowStart} onKeep={setKept} />)}
      {s.popup === "temp" && <TempSaveList s={s} />}
      {s.popup === "file" && <FilePopup s={s} />}
      {s.popup === "place" && <PlacePopup s={s} />}
      {s.popup === "photoEditor" && <PhotoEditorOverlay s={s} />}
      {s.popup === "oglink" && <OglinkLayer s={s} />}
      {notice && <p className="pe-notice" role="status">{notice}</p>}
    </div>
  );
}
