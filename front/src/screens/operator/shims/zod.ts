// 모든 값을 통과시키는 대체
// zod is not installed in the blog (#128). The copied ad-banner layout only builds
// schemas; this stand-in accepts every value until the screen is fitted to the blog API.
type Schema = { [method: string]: (...args: unknown[]) => unknown };

const schema: Schema = new Proxy({} as Schema, {
  get: (_target, prop) => {
    if (prop === "parse") {
      return (value: unknown) => value;
    }
    if (prop === "safeParse") {
      return (value: unknown) => ({ data: value, success: true });
    }
    if (prop === "then") {
      return undefined;
    }
    return () => schema;
  },
});

const z = schema;
export default z;
export { z };
export type infer<_T> = Record<string, unknown>;
