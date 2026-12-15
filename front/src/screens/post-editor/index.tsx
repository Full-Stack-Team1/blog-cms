// Write screen: the Naver blog editor's layout, sizes and behaviour as measured (2026-11-19).
// [발행] saves the post on the server (draft, then publish) and opens it; the other buttons only change screen state.
// What to connect next: button_action.md.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isImageFile, NEW_POST_START, NO_CATEGORY, NO_TOPIC, NOT_IMAGE, tagsText, usePostEditor, type PublishOptions, type PublishStart, type Published, PROTECTED_PASSWORD } from "@/hooks/use-post-editor";
import { useEditorKeys } from "@/hooks/use-editor-keys";
import { blogHref } from "@/utils/blog-routes";
import { usesLocalAuth } from "@/utils/local-auth";
import { currentDraft, draftPublished, draftScheduled, forgetDraft, loadDrafts, openDraft, saveDraft, setNewKind } from "@/utils/drafts";
import { scheduleText } from "@/utils/schedule";
import { addCategory, categoryIdOf, categoryLabel, loadForEdit, loadPublishDefaults, publishPost, updatePost, uploadFile, uploadPhoto, type EditablePost } from "@/utils/server-data";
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
import { EditorCanvas } from "./components/editor-canvas";
import { EditorUtils } from "./components/editor-utils";
import { PublishLayer } from "./components/publish-layer";
import { TempSaveList } from "./components/temp-save-list";
import { TemplateList } from "./components/template-list";
import { FilePopup } from "./components/file-popup";
import { PlacePopup } from "./components/place-popup";
import { PhotoEditorOverlay } from "./components/photo-editor-overlay";
import { OglinkLayer } from "./components/oglink-layer";
import { MarkdownLayer } from "./components/markdown-layer";
import { toBlocks, toDoc } from "@/utils/editor-doc";
export { toDoc } from "@/utils/editor-doc";

/** Shown for an edited post's category before my category list has loaded; 발행 then keeps the post's own category. */
const KEPT_CATEGORY = "기존 카테고리";
/** 공개 설정 values the server takes (#245 이웃·서로이웃, #254 보호). */
const SENT_VISIBILITY: readonly string[] = ["public", "neighbor", "mutual", "private", "protected"];
/** 주제: the picked name, or null when none is picked (탐색 narrows search by it). */
const sentTopic = (topic: string) => (topic === NO_TOPIC ? null : topic);
/** How long a "not connected yet" notice stays. */
const NOTICE_MS = 2600;

export default function PostEditor({ author = "나" }: { author?: string }) {
  const editor = usePostEditor();
  const navigate = useNavigate();
  // 수정하기 (?edit=<id>): the saved post fills the editor, and 발행 saves it with PATCH.
  const [params] = useSearchParams();
  const editId = params.get("edit");
  // 관리 > 공지·페이지·서식 쓰기 (?type=notice|page|template): the kind goes with the first save, 공지 publishes with isNotice,
  // 서식 is only saved (민성 님 유저 시나리오 A 공지·페이지·서식 후보, #317).
  const type = params.get("type");
  const kind = type === "page" || type === "template" ? type : "post";
  useEffect(() => { setNewKind(editId ? "post" : kind); }, [kind, editId]);
  // [발행] once at a time: a second click while the first is on its way made two posts (유저 시나리오 A 글쓰기 후보).
  const publishing = useRef(false);
  const editing = useRef<EditablePost | null>(null);
  // The 발행 window starts from the saved post's 공개 설정·태그·카테고리, else 발행 would turn it private and drop its tags.
  // State, not a ref: the post arrives after the first render.
  const [editStart, setEditStart] = useState<{ visibility: string; tags: string; categoryId: string | null; options: PublishOptions; topic: string | null; isNotice?: boolean } | null>(null);
  // 새 글의 발행 창 시작 값 (A20·A22): "이 설정을 기본값으로 유지"로 저장한 값, 없으면 콘텐츠 설정의 기본 글 상태
  // (GET /api/posts/publish-defaults). 오기 전에는 NEW_POST_START(비공개).
  const [defaults, setDefaults] = useState<PublishStart | null>(null);
  useEffect(() => {
    if (editId || usesLocalAuth()) return;
    let live = true;
    void loadPublishDefaults().then((d) => {
      if (!live || !d) return;
      setDefaults({ visibility: d.visibility, tags: "", category: d.categoryId ? categoryLabel(d.categoryId) || null : null, options: d.options, topic: d.topic ?? NO_TOPIC, isNotice: type === "notice" });
    });
    return () => { live = false; };
  }, [editId, type]);
  // The category name is looked up when the window opens: my category list may arrive after the post.
  const publishStart: PublishStart = editStart
    ? { visibility: editStart.visibility, tags: editStart.tags, category: editStart.categoryId ? categoryLabel(editStart.categoryId) || KEPT_CATEGORY : NO_CATEGORY, options: editStart.options, topic: editStart.topic ?? NO_TOPIC, isNotice: editStart.isNotice }
    : defaults ?? { ...NEW_POST_START, isNotice: type === "notice" };
  // What the 발행 window last showed: closing and reopening it (or 취소 on the phone) keeps the choices made.
  const [kept, setKept] = useState<PublishStart | null>(null);
  // 예약 발행 (#428): only a new post or a draft can be scheduled, and a scheduled draft reopens the window on its time.
  const windowStart: PublishStart = { ...(kept ?? publishStart), schedulable: !editId && !usesLocalAuth(), publishAt: editId ? null : currentDraft()?.publishAt ?? null };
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
      setEditStart({ visibility: post.visibility, tags: tagsText(post.tags), categoryId: post.categoryId, options: post.options, topic: post.topic, isNotice: post.isNotice });
      setKept(null);
      const blocks = toBlocks(post.doc);
      load(post.title, blocks, blocks.find((b) => b.type === "image" && post.coverPhotoId && b.src === `/api/media/${post.coverPhotoId}`)?.id ?? null);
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
      if (publishing.current) { editor.say("발행하는 중이에요…"); return; }
      // 서식 is never published: [발행] saves it and goes to 서식 관리.
      if (!editId && kind === "template") {
        publishing.current = true;
        void saveDraft(title, toDoc(editor.blocks)).then((err) => {
          publishing.current = false;
          if (err) { editor.say(err); return; }
          void draftPublished();
          navigate(blogHref.manage("templates"), { replace: true });
        });
        return;
      }
      // A value the server does not know is kept private (see SENT_VISIBILITY).
      const visibility = SENT_VISIBILITY.includes(p.visibility) ? p.visibility : "private";
      const doc = toDoc(editor.blocks);
      const saved = editing.current;
      // 대표 사진: the picked uploaded photo; null lets the server take the first photo.
      const coverBlock = editor.blocks.find((b) => b.id === editor.cover && b.type === "image" && b.src.startsWith("/api/media/"));
      const coverPhotoId = coverBlock ? coverBlock.src.slice("/api/media/".length) : null;
      // 보호: a new password is needed unless the post was already protected (then an empty box keeps the old one).
      const keepsPassword = Boolean(editId && saved && saved.visibility === "protected");
      const password = visibility === "protected" ? (p.password ?? "") : "";
      if (visibility === "protected" && !(keepsPassword && !password) && ([...password].length < PROTECTED_PASSWORD.min || [...password].length > PROTECTED_PASSWORD.max)) {
        editor.say(`보호 글 비밀번호는 ${PROTECTED_PASSWORD.min}~${PROTECTED_PASSWORD.max}자로 입력해 주세요.`); return;
      }
      const secret = visibility === "protected" && password ? { password } : {};
      // An edited post whose category was left as it started keeps its own id, whatever name the window showed.
      const keptId = editId && saved && p.category === publishStart.category;
      const mine = keptId ? saved.categoryId : categoryIdOf(p.category);
      const send = (categoryId: string | null) => {
      if (editId && saved) {
        editor.say("고친 글을 저장하는 중이에요…");
        void updatePost(editId, saved.revision, title, doc, { visibility, tags: p.tags, categoryId, options: p.options, topic: sentTopic(p.topic), coverPhotoId, ...secret, isNotice: Boolean(p.isNotice), ...(p.keepDefault ? { keepDefault: true } : {}) }).then((err) => {
          if (err) { editor.say(err); return; }
          navigate(blogHref.post(editId), { replace: true });
        });
        return;
      }
      const publishAt = p.publishAt ?? null;
      editor.say(publishAt ? "예약하는 중이에요…" : "발행하는 중이에요…");
      // A page has no category, tags or 공지 (#317); a 공지 is a post with isNotice.
      const page = kind === "page";
      publishing.current = true;
      void publishPost(title, doc, { visibility, tags: page ? [] : p.tags, categoryId: page ? null : categoryId, options: p.options, topic: sentTopic(p.topic), coverPhotoId, ...secret, ...(publishAt ? { publishAt } : {}), ...(!page && (type === "notice" || p.isNotice) ? { isNotice: true } : {}), ...(p.keepDefault ? { keepDefault: true } : {}) }, currentDraft()).then((r) => {
        publishing.current = false;
        if ("error" in r) { editor.say(r.error); return; }
        // 예약: the post stays here as the scheduled draft (button_action.md 1-3 "예약 발행 화면").
        if (r.publishAt) {
          editor.setPopup(null);
          void draftScheduled(r.id, r.revision, r.publishAt);
          editor.say(`${scheduleText(r.publishAt)}에 발행하도록 예약했어요. 임시저장 글에서 보거나 취소할 수 있어요.`);
          return;
        }
        void draftPublished();
        navigate(blogHref.post(r.id), { replace: true });
      });
      };
      if (keptId || mine !== null || p.category === NO_CATEGORY || kind === "page") { send(mine); return; }
      // 함께 쓰는 카테고리 my blog does not have yet: it is added to my blog first.
      publishing.current = true;
      void addCategory(p.category).then((r) => {
        publishing.current = false;
        if ("error" in r) editor.say(r.error); else send(r.id);
      });
    },
  }, [editor, navigate, editId, publishStart.category, kind, type]);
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

  // Ctrl+Z·Ctrl+Y, Delete (팀장 2026-12-16).
  useEditorKeys(s);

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
      {!phone && (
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
      {s.popup === "template" && <TemplateList s={s} />}
      {s.popup === "file" && <FilePopup s={s} />}
      {s.popup === "place" && <PlacePopup s={s} />}
      {s.popup === "photoEditor" && <PhotoEditorOverlay s={s} />}
      {s.popup === "oglink" && <OglinkLayer s={s} />}
      {s.popup === "markdown" && <MarkdownLayer s={s} />}
      {notice && <p className="pe-notice" role="status">{notice}</p>}
    </div>
  );
}
