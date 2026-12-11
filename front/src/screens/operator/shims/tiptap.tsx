// 아무것도 안 하는 편집기(블로그 편집기 연결은 화면 작업 때)
// Tiptap is not installed in the blog yet (#128). The copied editor screens get an
// inert editor so they render; editing comes when the blog's own editor is wired in.
export type JSONContent = { attrs?: Record<string, unknown>; content?: JSONContent[]; text?: string; type?: string };
export type Editor = null;

const extension = { configure: () => extension, extend: () => extension };

export default extension;
export const StarterKit = extension;
export const TextStyle = extension;
export const FontSize = extension;
export const Image = extension;

export const useEditor = (): Editor => null;

export function EditorContent(_props: { className?: string; editor: Editor }) {
  return <p className="text-muted-foreground text-sm">편집기는 아직 연결되지 않았어요.</p>;
}
