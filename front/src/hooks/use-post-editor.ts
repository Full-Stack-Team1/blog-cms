// State of the 글쓰기 screen. Everything stays in the browser tab: nothing here calls a server
// (what each button must do on the server is in button_action.md).
import { useCallback, useMemo, useState, type KeyboardEvent } from "react";
import { useEditHistory, type Snapshot } from "@/hooks/use-edit-history";
import { newBlock, START_LOOK, type Block, type BlockType, type DocKey, type Look, type MenuKey } from "@/utils/post-editor-config";

export type Popup = "publish" | "temp" | "template" | "file" | "place" | "photoEditor" | "oglink" | "markdown" | null;
export type ViewMode = "pc" | "mobile" | "tablet";
/** What 발행 chose. Kept in this tab only: the screen then shows the post as readers would (글 보기). */
/** The 발행 window's 댓글·공감·검색·공유·외부 공유 checks (PostOptions in /api/posts.ts). */
export type PublishOptions = { comment: boolean; like: boolean; search: boolean; share: boolean; external: boolean };
export const DEFAULT_OPTIONS: PublishOptions = { comment: true, like: true, search: true, share: true, external: true };
/** publishAt: null publishes now, an ISO time schedules the draft (예약 발행, #428). */
/** isNotice: 공지사항으로 등록, keepDefault: 이 설정을 기본값으로 유지 (A20·A22, 2026-12-13). */
export type Published = { category: string; topic: string; visibility: string; tags: string[]; options: PublishOptions; at: Date; password?: string; publishAt?: string | null; isNotice?: boolean; keepDefault?: boolean };
/** 보호 글 비밀번호 (#254): 4–30 characters, spaces count. */
export const PROTECTED_PASSWORD = { min: 4, max: 30 } as const;
/** Splits "#여행 #제주, 맛집" into ["여행", "제주", "맛집"] at spaces, commas and #; at most 30, like the measured tag box. */
export const TAG_MAX = 30;
export const parseTags = (raw: string) => [...new Set(raw.split(/[\s,#]+/).map((t) => t.trim()).filter(Boolean))].slice(0, TAG_MAX);
/**
 * Enter in the tag box ends the tag being typed with ", " instead of doing nothing. Skipped while a Korean syllable is
 * still being composed, or its last letter would be typed twice.
 */
export function endTagOnEnter(e: KeyboardEvent<HTMLInputElement>, setTags: (change: (raw: string) => string) => void) {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
  e.preventDefault();
  setTags((raw) => (raw.trim() === "" || /[\s,#]$/.test(raw) ? raw : `${raw}, `));
}
/** The tag box text for saved tags, so editing a post starts from them (button_action.md 1-3). */
export const tagsText = (tags: readonly string[]) => tags.join(", ");
/** The category choice for a post saved without one; categoryIdOf finds no id for it, so it is sent as null. */
export const NO_CATEGORY = "카테고리 없음";
/** What the 발행 window starts from: the saved post's values when editing (8-4 수정하기), else a new post's. */
/** 주제 not picked: sent as null (posts.topic). */
export const NO_TOPIC = "주제 선택 안 함";
/** schedulable shows the 발행 시간 row (a new post or a draft, on the server); publishAt is the draft's schedule, if any (#428). */
export type PublishStart = { visibility: string; tags: string; category: string | null; options?: PublishOptions; topic?: string; schedulable?: boolean; publishAt?: string | null; isNotice?: boolean };
/** A new post starts as 비공개 with no tags; category null means the first of my categories (button_action.md 0-2, 8-1). */
export const NEW_POST_START: PublishStart = { visibility: "private", tags: "", category: null };
/** Photo kinds the pickers offer and the server takes (POST /api/media/images). */
/** 서버 규칙(backend media-image.ts: JPG·PNG·WebP)과 같게 (A5, 2026-12-13). */
export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
/** The file pickers still let people choose "모든 파일", so a picked file is checked again before it becomes a photo. */
export const isImageFile = (f: File) => IMAGE_TYPES.split(",").includes(f.type);
export const NOT_IMAGE = "사진 파일(JPG·PNG·WebP)만 넣을 수 있어요.";
/** The next view each press of the view button gives (PC → 모바일 → 태블릿 → PC). */
const NEXT_VIEW: Record<ViewMode, ViewMode> = { pc: "mobile", mobile: "tablet", tablet: "pc" };
export type TextMarks = { bold: boolean; italic: boolean; underline: boolean; strike: boolean; docWidth: boolean };
export type TextStyle = Look;

const NO_MARKS: TextMarks = { bold: false, italic: false, underline: false, strike: false, docWidth: true };

export function usePostEditor() {
  const [title, setTitle] = useState("");
  const [blocks, setBlocks] = useState<Block[]>(() => [newBlock("text")]);
  /** "title", a block id, or null. */
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuKey | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const [view, setView] = useState<ViewMode>("pc");
  const [marks, setMarks] = useState<TextMarks>(NO_MARKS);
  /** Look used when nothing with its own look is selected (the title). */
  const [titleLook, setTitleLook] = useState<Look>(START_LOOK);
  const [notice, setNotice] = useState("");
  /** Time of the last change in this tab; the real autosave is the team's job (button_action.md 1-1). */
  const [changedAt, setChangedAt] = useState<Date | null>(null);
  const [published, setPublished] = useState<Published | null>(null);
  // 대표 사진 (3-1): the image block picked with [대표]; null = the first photo (the server's default too).
  const [cover, setCover] = useState<string | null>(null);

  const touch = () => setChangedAt(new Date());
  /** Goes up at each 실행 취소·다시 실행: the 본문 boxes then take block.doc back even when only its 굵게 changed. */
  const [restored, setRestored] = useState(0);
  const snapshot = useMemo<Snapshot>(() => ({ title, blocks, cover, selected }), [title, blocks, cover, selected]);
  const restore = useCallback((to: Snapshot) => {
    setTitle(to.title);
    setBlocks(to.blocks);
    setCover(to.cover);
    setSelected(to.selected);
    setMenu(null);
    setRestored((n) => n + 1);
    setChangedAt(new Date());
  }, []);
  const history = useEditHistory(snapshot, restore);
  const current = blocks.find((b) => b.id === selected) ?? null;
  const selectedType: BlockType | "title" = selected === "title" ? "title" : current?.type ?? "text";

  /** Puts a block after the selected one (or at the end) and selects it, as the measured editor does. */
  const insert = useCallback((type: BlockType, variant?: string, patch: Partial<Block> = {}) => {
    const block = { ...newBlock(type, variant), ...patch };
    setBlocks((now) => {
      const at = now.findIndex((b) => b.id === selected);
      const next = [...now];
      next.splice(at < 0 ? now.length : at + 1, 0, block);
      // A divider is followed by an empty paragraph so the caret has somewhere to go.
      if (type === "divider") next.splice(next.indexOf(block) + 1, 0, newBlock("text"));
      return next;
    });
    setSelected(block.id);
    setMenu(null);
    touch();
    return block.id;
  }, [selected]);

  const update = (id: string, patch: Partial<Block>) => { setBlocks((now) => now.map((b) => (b.id === id ? { ...b, ...patch } : b))); touch(); };
  const remove = (id: string) => {
    setBlocks((now) => { const next = now.filter((b) => b.id !== id); return next.length ? next : [newBlock("text")]; });
    setSelected(null);
    touch();
  };
  /** Drag and drop: puts the dragged block before the target. */
  const move = (id: string, beforeId: string) => {
    if (id === beforeId) return;
    setBlocks((now) => {
      const moving = now.find((b) => b.id === id);
      if (!moving) return now;
      const rest = now.filter((b) => b.id !== id);
      const at = rest.findIndex((b) => b.id === beforeId);
      rest.splice(at < 0 ? rest.length : at, 0, moving);
      return rest;
    });
    setSelected(id);
    touch();
  };
  const style: Look = current ? current.look : titleLook;
  /** The 2행 toolbar changes the selected block's look (or the title's). */
  const setStyle = (next: Look) => { if (current) update(current.id, { look: next }); else setTitleLook(next); };
  const toggleMenu = (key: MenuKey) => setMenu((m) => (m === key ? null : key));
  const nextView = () => setView((v) => NEXT_VIEW[v]);
  const say = (text: string) => setNotice(text);
  /** What an insert tool does (1행 툴바 on PC, ··· panel on phones). 사진 opens a file picker in the component. */
  const runTool = (key: Exclude<DocKey, "image">) => {
    setMenu(null);
    switch (key) {
      case "quotation": case "divider": case "code": case "table": insert(key); return;
      case "oglink": return setPopup("oglink");
      case "markdown": return setPopup("markdown");
      case "file": return setPopup("file");
      case "map": return setPopup("place");
    }
  };
  /** Picked photos become image blocks previewed from this tab only (upload: button_action.md 3-1). */
  const addImages = (files: FileList | null) => {
    for (const f of files ? [...files] : []) {
      if (!isImageFile(f)) { say(NOT_IMAGE); continue; }
      insert("image", "default", { src: URL.createObjectURL(f), sub: f.name });
    }
  };
  /** 사진 교체 (2행 툴바): only photos; the server version uploads it first (screens/post-editor). */
  const replaceImage = (id: string, f: File) => {
    if (!isImageFile(f)) { say(NOT_IMAGE); return; }
    update(id, { src: URL.createObjectURL(f), sub: f.name });
  };

  /** 내 컴퓨터 → a file block showing its name only (upload: the server version in screens/post-editor, 3-5). */
  const addFile = (f: File) => { insert("file", "default", { sub: f.name }); };

  return {
    title, setTitle: (t: string) => { setTitle(t); touch(); }, blocks, selected, setSelected, current, selectedType,
    menu, setMenu, toggleMenu, popup, setPopup, view, nextView,
    marks, setMarks, style, setStyle, titleLook, notice, say, changedAt,
    insert, update, remove, move, undo: history.undo, redo: history.redo, restored, runTool, addImages, replaceImage, addFile, cover, setCover,
    /** [저장] and 임시저장 글 → 불러오기; the server version is in screens/post-editor (utils/drafts.ts). */
    saveDraft: () => say("저장은 서버에 연결된 화면에서 돼요 (button_action.md 1-2)"),
    openDraft: (_id: string) => {},
    /** 수정하기: the saved post's title and blocks replace the empty editor. */
    load: (t: string, list: Block[], coverId: string | null = null) => {
      const next = list.length ? list : [newBlock("text")];
      setTitle(t);
      setBlocks(next);
      setCover(coverId);
      history.reset({ title: t, blocks: next, cover: coverId, selected: null });
    },
    published, publish: (p: Omit<Published, "at">) => { setPopup(null); setMenu(null); setSelected(null); setPublished({ ...p, at: new Date() }); }, editAgain: () => setPublished(null),
  };
}
export type PostEditorState = ReturnType<typeof usePostEditor>;
