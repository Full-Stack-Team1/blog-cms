// 움직임 없는 대체(블로그는 gsap를 안 쓴다)
// gsap is not installed in the blog (#128). Ad banner text in the operator preview
// is shown still; these no-ops keep the copied animation components rendering.
type Context = { revert: () => void };

const gsap = {
  context: (_fn: () => void, _scope?: unknown): Context => ({ revert: () => undefined }),
  fromTo: () => undefined,
  registerPlugin: (..._plugins: unknown[]) => undefined,
  set: () => undefined,
  to: () => undefined,
};

export default gsap;

export class SplitText {
  chars: HTMLElement[] = [];
  constructor(_target: unknown, _options?: unknown) {}
  revert() {}
}
