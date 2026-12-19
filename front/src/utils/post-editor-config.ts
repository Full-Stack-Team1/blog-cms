// Buttons and choices of the write screen. Order, labels and tooltips follow the measured Naver blog editor
// (measured 2026-11-19). What each button must do once connected is in button_action.md.
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Braces,
  FolderPlus, Highlighter, Image, Italic, LayoutTemplate, Link, List, MapPin, Minus, Omega, Pencil,
  Quote, RefreshCw, Scaling, Strikethrough, Table, Type, Underline,
  WrapText, Hash, type LucideIcon,
} from "lucide-react";

// Only features both Naver and Tistory have are kept (user decision 2026-11-20; the comparison is in button_action.md section 7).
import type { JSONContent } from "@tiptap/core";
export type BlockType = "text" | "quotation" | "divider" | "image" | "code" | "table" | "place" | "file" | "oglink";
export type Align = "left" | "center" | "right";
/** 사진: 작게 · 문서 너비 · 옆트임 · 글자처럼(inline, 2-7). 표는 doc = 문서 너비, small = 내용 너비(표 너비 버튼). */
export type Arrange = "small" | "doc" | "side" | "inline";

/** One block of the document. Only the fields its type uses are set. */
export type Block = {
  id: string;
  type: BlockType;
  align: Align;
  /** Text, quote body or code. */
  text: string;
  /** Quote source, file name, schedule/place/formula caption. */
  sub: string;
  /** Quote style, divider style, code background or table style. */
  variant: string;
  /** Local preview of a picked image, video or sticker (never uploaded here). */
  src: string;
  arrange: Arrange;
  rows: string[][];
  /** Paragraph look chosen in the row 2 toolbar (style, font, size, align, line spacing, list, colour). */
  look: Look;
  /** A file block's size in bytes, once it is on the server (src is then file:<id>). */
  size?: number;
  /** A text block's TipTap content (bold, links, lists…), kept as the editor's JSON; text stays its plain text. */
  doc?: JSONContent;
  /** A 장소 block's place from the search (GET /api/places/search); variant is its map type (image·text). */
  place?: { id: string; name: string; address: string; lat: number; lng: number; provider: "naver" | "google" };
  /** A 링크 카드 block: the address and what the server read from it (POST /api/link-preview). */
  link?: { url: string; title?: string | null; description?: string | null; image?: string | null; siteName?: string | null };
  /** 사진 설명 (A5): 사진 아래 글, 문서에는 image.title로 저장한다(sub는 파일 이름·대체 글). */
  caption?: string;
  /** 사진 크기 (A6): 크기 창의 너비·높이(px). 없으면 칸 너비에 맞춤. */
  width?: number;
  height?: number;
  /** 표 테두리 (A2): 선 모양(TABLE_BORDER_KEY 값)과 색. */
  border?: string;
  borderColor?: string;
};
export type Look = { format: string; font: string; size: string; align: string; lineHeight: string; list: string; fontColor: string; bgColor: string };
export const START_LOOK: Look = { format: "본문", font: "나눔고딕", size: "15", align: "left", lineHeight: "180%", list: "목록해제", fontColor: "", bgColor: "" };
/** 설정 > 기본 서체 (PATCH /api/blog/settings { font }): 새 글·새 블록이 이 서체와 크기로 시작한다(유저 시나리오 B 서체·공유 문제 1). */
export function setStartFont(font: string, size: string) {
  if ((FONTS as readonly string[]).includes(font)) START_LOOK.font = font as Look["font"];
  if (/^\d+$/.test(size)) START_LOOK.size = size as Look["size"];
}

// Removed: MYBOX, 내돈내산, 글감, 내 클립, templates (user decision), formula (not in Tistory), video, sticker, schedule, library (not in Tistory's toolbar).
export type DocKey = "image" | "quotation" | "divider" | "oglink" | "file" | "code" | "table" | "markdown" | "map";
export type DocItem =
  | { kind: "button"; key: DocKey; label: string; tip: string; icon: LucideIcon }
  | { kind: "split"; key: "quotation" | "divider"; label: string; tip: string; optionTip: string; icon: LucideIcon }
  | { kind: "line" };

/** Row 1 document toolbar: Naver's order, shared features only. */
export const DOC_ITEMS: DocItem[] = [
  { kind: "button", key: "image", label: "사진", tip: "사진 추가", icon: Image },
  { kind: "split", key: "quotation", label: "인용구", tip: "인용구 추가", optionTip: "인용구 선택", icon: Quote },
  { kind: "split", key: "divider", label: "구분선", tip: "구분선 추가", optionTip: "구분선 선택", icon: Minus },
  { kind: "button", key: "oglink", label: "링크 카드", tip: "링크 카드 추가", icon: Link },
  { kind: "button", key: "file", label: "파일", tip: "파일 추가", icon: FolderPlus },
  { kind: "button", key: "code", label: "소스코드", tip: "소스코드 추가", icon: Braces },
  { kind: "button", key: "table", label: "표", tip: "표 추가", icon: Table },
  // 마크다운 미리보기 (공동작업규칙 4절 (1)-선택1): write markdown, see it drawn, then put it in the post.
  { kind: "button", key: "markdown", label: "마크다운", tip: "마크다운으로 쓰기", icon: Hash },
  { kind: "line" },
  { kind: "button", key: "map", label: "장소", tip: "장소 추가", icon: MapPin },
];

export type MenuKey = "format" | "font" | "align" | "list" | "fontColor" | "bgColor" | "cellBg" | "special" | "link"
  | "tableStyle" | "tableBorder" | "textArrange" | "resize" | "quoteOptions" | "dividerOptions";
export type GroupKey = "align3" | "arrange3" | "codeStyle" | "quoteStyle" | "mapType" | "tableAlign";
export type PropItem =
  | { kind: "select"; menu: "format" | "font"; tip: string }
  | { kind: "toggle"; key: "bold" | "italic" | "underline" | "strike" | "docWidth"; tip: string; icon: LucideIcon }
  | { kind: "color"; menu: "fontColor" | "bgColor" | "cellBg"; tip: string }
  | { kind: "menu"; menu: MenuKey; tip: string; icon: LucideIcon; text?: string }
  | { kind: "action"; key: string; tip: string; icon: LucideIcon; text?: string }
  | { kind: "group"; key: GroupKey }
  | { kind: "sep" };

const sep: PropItem = { kind: "sep" };
const textStyle: PropItem[] = [
  { kind: "toggle", key: "bold", tip: "굵기 적용", icon: Bold },
  { kind: "toggle", key: "italic", tip: "기울이기 적용", icon: Italic },
  { kind: "toggle", key: "underline", tip: "밑줄 적용", icon: Underline },
  { kind: "toggle", key: "strike", tip: "취소선 적용", icon: Strikethrough },
  { kind: "color", menu: "fontColor", tip: "글자색 변경" },
  { kind: "color", menu: "bgColor", tip: "글자 배경색 변경" },
];
const paragraph: PropItem[] = [
  { kind: "menu", menu: "align", tip: "정렬 열기", icon: AlignLeft },
  { kind: "menu", menu: "list", tip: "목록 열기", icon: List },
];
const align3: PropItem = { kind: "group", key: "align3" };
const arrange3: PropItem = { kind: "group", key: "arrange3" };

/** Row 2 property toolbar: differs per chosen block type. */
export const PROP_ITEMS: Record<BlockType | "title", PropItem[]> = {
  title: [
    { kind: "select", menu: "font", tip: "서체 변경" }, sep,
    { kind: "menu", menu: "align", tip: "정렬 열기", icon: AlignLeft },
  ],
  text: [
    { kind: "select", menu: "format", tip: "문단 서식 변경" }, { kind: "select", menu: "font", tip: "서체 변경" }, sep,
    ...textStyle, sep, ...paragraph, sep,
    { kind: "menu", menu: "special", tip: "특수문자 열기", icon: Omega },
    { kind: "menu", menu: "link", tip: "글자에 링크 걸기", icon: Link },
  ],
  quotation: [
    { kind: "select", menu: "format", tip: "문단 서식 변경" },
    { kind: "toggle", key: "bold", tip: "굵기 적용", icon: Bold }, { kind: "toggle", key: "italic", tip: "기울이기 적용", icon: Italic },
    { kind: "toggle", key: "underline", tip: "밑줄 적용", icon: Underline }, { kind: "color", menu: "fontColor", tip: "글자색 변경" }, sep,
    { kind: "group", key: "quoteStyle" }, sep,
    { kind: "toggle", key: "docWidth", tip: "문서 너비", icon: WrapText },
    { kind: "menu", menu: "textArrange", tip: "문단 내 배치 열기", icon: AlignLeft },
  ],
  divider: [align3],
  oglink: [align3],
  image: [
    align3, sep, { kind: "action", key: "replace", tip: "사진 교체", icon: RefreshCw, text: "교체" },
    sep, { kind: "action", key: "photoEdit", tip: "사진 편집", icon: Pencil, text: "편집" },
    sep, { kind: "menu", menu: "resize", tip: "크기 변경 열기", icon: Scaling, text: "크기" },
    sep, arrange3, sep, { kind: "menu", menu: "textArrange", tip: "문단 내 배치 열기", icon: AlignLeft },
    { kind: "action", key: "inlineImage", tip: "글자처럼 변환", icon: Type },
  ],
  code: [align3, sep, { kind: "group", key: "codeStyle" }],
  table: [
    { kind: "select", menu: "font", tip: "서체 변경" }, sep,
    ...textStyle, sep, ...paragraph, sep,
    { kind: "menu", menu: "special", tip: "특수문자 열기", icon: Omega },
    sep,
    { kind: "group", key: "tableAlign" },
    { kind: "action", key: "tableWidth", tip: "표 너비", icon: Scaling },
    { kind: "color", menu: "cellBg", tip: "셀 배경색" },
    { kind: "menu", menu: "tableBorder", tip: "표 테두리 열기", icon: Table },
    { kind: "menu", menu: "tableStyle", tip: "표 스타일 열기", icon: LayoutTemplate },
  ],
  place: [align3, sep, { kind: "group", key: "mapType" }, sep, { kind: "action", key: "placeEdit", tip: "장소 편집", icon: Pencil, text: "편집" }],
  file: [align3],
};

export const ALIGN_ICONS: Record<Align, LucideIcon> = { left: AlignLeft, center: AlignCenter, right: AlignRight };
export const ALIGN_LABEL: Record<Align, string> = { left: "왼쪽 정렬", center: "가운데 정렬", right: "오른쪽 정렬" };
export const ARRANGE_LABEL: Record<Exclude<Arrange, "inline">, string> = { small: "작게", doc: "문서 너비", side: "옆트임" };
export const HIGHLIGHT_ICON = Highlighter;

/** Group buttons: value + tooltip. */
export const GROUPS: Record<GroupKey, { value: string; tip: string }[]> = {
  align3: (["left", "center", "right"] as Align[]).map((a) => ({ value: a, tip: ALIGN_LABEL[a] })),
  tableAlign: (["left", "center", "right"] as Align[]).map((a) => ({ value: a, tip: ALIGN_LABEL[a] })),
  arrange3: (["small", "doc", "side"] as const).map((a) => ({ value: a, tip: ARRANGE_LABEL[a] })),
  codeStyle: [{ value: "default", tip: "흰 배경" }, { value: "stripe", tip: "회색 가로줄 배경" }, { value: "black", tip: "어두운 배경" }],
  quoteStyle: QUOTE_STYLES_TIPS(),
  mapType: [{ value: "image", tip: "이미지형으로 변경" }, { value: "text", tip: "텍스트형으로 변경" }],
};
function QUOTE_STYLES_TIPS() {
  return ["default", "line", "bubble", "underline", "postit", "corner"].map((value, i) => ({ value, tip: `인용구 ${i + 1}` }));
}

// ── Choices in the lists and small windows (as in the Naver editor) ─────────────────────────
export const FORMATS = ["본문", "소제목", "인용구"] as const;
export const FONTS = ["기본서체", "나눔고딕", "나눔명조", "나눔바른고딕", "나눔스퀘어", "마루부리", "다시시작해", "바른히피", "우리딸손글씨"] as const;
/** Name shown for a 서체. The default is saved as "나눔고딕" (the API checks that name) but is drawn, and shown, as Pretendard (#586). */
export const fontLabel = (name: string) => (name === "나눔고딕" ? "프리텐다드" : name);
/** CSS font stack for each 서체 (tokens.css --pe-font-*). */
export const FONT_FAMILY: Record<string, string> = {
  기본서체: "var(--pe-font-system)", 나눔고딕: "var(--pe-font)", 나눔명조: "var(--pe-font-serif)", 나눔바른고딕: "var(--pe-font-barun)",
  나눔스퀘어: "var(--pe-font-square)", 마루부리: "var(--pe-font-maruburi)", 다시시작해: "var(--pe-font-dasi)", 바른히피: "var(--pe-font-hipi)", 우리딸손글씨: "var(--pe-font-uriddal)",
};
export const LISTS = ["기호목록", "숫자목록", "목록해제"] as const;
export const QUOTE_STYLES = ["default", "line", "bubble", "underline", "postit", "corner"] as const;
export const DIVIDER_STYLES = ["default", "line1", "line2", "line3", "line4", "line5", "line6", "line7"] as const;
export const TABLE_STYLES = ["표1", "표2", "표3", "표4", "표5", "표6", "표7", "표8"] as const;
export const TABLE_BORDERS = ["가는선", "굵은선", "점선", "이중선", "굵은 이중선"] as const;
/** 표 테두리 이름 → 문서에 저장하는 값(table.border, 영문 소문자만 받는다). */
export const TABLE_BORDER_KEY: Record<(typeof TABLE_BORDERS)[number], string> = { 가는선: "thin", 굵은선: "thick", 점선: "dotted", 이중선: "double", "굵은 이중선": "double-thick" };
export const TEXT_ARRANGE = ["문단 왼쪽", "문단 가운데", "문단 오른쪽"] as const;
/** Special characters: only the first group was measured (N-016); the other groups hold common symbols. */
export const SPECIAL_LETTERS: { name: string; chars: string[] }[] = [
  { name: "많이쓰는 기호", chars: [..."※☆★●·◆→↑▶♥♬♪☞©☎㉿∞￥￡℃"] },
  { name: "숫자와 단위", chars: [..."①②③④⑤⑥⑦⑧⑨⑩ⅠⅡⅢⅣⅤ㎎㎏㎜㎝㎞㎡㏄"] },
  { name: "원,괄호", chars: [..."㉠㉡㉢㉣㉤㉥㉦㉧㈀㈁㈂㈃「」『』【】〈〉《》"] },
  { name: "한글", chars: [..."ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅑㅓㅕㅗㅛ"] },
  { name: "그리스,라틴어", chars: [..."αβγδεζηθικλμνξοπρστυ"] },
  { name: "일본어", chars: [..."あいうえおかきくけこアイウエオカキクケコ"] },
];
/** Publish topics. Only the first column's heading was measured. */
export const TOPICS: string[][] = [
  ["문학·책", "영화", "미술·디자인", "공연·전시", "음악", "드라마", "스타·연예인", "만화·애니", "방송"],
  ["일상·생각", "육아·결혼", "반려동물", "좋은글·이미지", "패션·미용", "인테리어·DIY", "요리·레시피", "상품리뷰", "원예·재배"],
  ["게임", "스포츠", "사진", "자동차", "취미", "국내여행", "세계여행", "맛집"],
  ["IT·컴퓨터", "사회·정치", "건강·의학", "비즈니스·경제", "어학·외국어", "교육·학문"],
];
export const PHOTO_TOOLS = ["크기", "자르기", "필터", "보정", "액자", "서명", "모자이크", "텍스트", "스티커", "회전"] as const;
export const CROP_RATIOS = ["원본", "자유", "16:9", "3:2", "4:3", "1:1", "3:4", "2:3", "9:16"] as const;
export const FRAMES = ["적용 안함", "하얀 액자", "검은 액자", "둥근 액자", "투명 모서리 액자", "낡은 액자", "종이 액자"] as const;
export const RESIZE_PRESETS = ["400", "600", "700", "900", "1000", "1200"] as const;

/** A new block of a type, with the defaults the measured editor inserts. */
export function newBlock(type: BlockType, variant = "default"): Block {
  const rows = type === "table" ? [["", "", ""], ["", "", ""], ["", "", ""]] : [];
  return { id: crypto.randomUUID(), type, align: type === "quotation" ? "center" : "left", text: "", sub: "", variant, src: "", arrange: "doc", rows, look: { ...START_LOOK, ...(type === "quotation" ? { format: "인용구", size: "19", align: "center" } : type === "code" ? { size: "13" } : {}) } };
}
