// 서버를 부르지 않고 fake-data를 돌려준다(화면마다 /api/admin 호출로 바꾼다)
import { emptyResult, fakeCall } from "./fake-data";

// Stand-in for Op's oRPC client (#128, front only). `orpc.a.b.queryOptions()` and
// `client.a.b(input)` keep their shape but never reach a server.
type Options = Record<string, unknown> & { input?: unknown };

// A "get one by id" call answers "not found" (null), as it would for an id the server does not have.
const isLookup = (path: string[], input: unknown) =>
  /^get/.test(path.at(-1) ?? "") &&
  typeof input === "object" &&
  input !== null &&
  Object.keys(input).some((k) => /id$/i.test(k));

const terminal = (path: string[], name: string) => {
  const key = (options?: Options) => [path, options?.input ?? null];
  const answer = (input: unknown) => async () => (isLookup(path, input) ? null : emptyResult());
  switch (name) {
    case "queryOptions":
      return ({ input, ...rest }: Options = {}) => ({ ...rest, queryKey: key({ input }), queryFn: answer(input) });
    case "infiniteOptions":
      return ({ input, ...rest }: Options = {}) => ({
        ...rest,
        queryKey: key({ input }),
        queryFn: fakeCall,
        getNextPageParam: () => undefined,
      });
    case "mutationOptions":
      return (options: Options = {}) => ({ ...options, mutationKey: [path], mutationFn: fakeCall });
    case "key":
    case "queryKey":
    case "mutationKey":
      return key;
    case "call":
      return fakeCall;
    default:
      return undefined;
  }
};

const deepProxy = (path: string[]): unknown =>
  new Proxy(fakeCall, {
    get: (_target, prop) => {
      if (typeof prop !== "string" || prop === "then") {
        return undefined;
      }
      return terminal(path, prop) ?? deepProxy([...path, prop]);
    },
  });

export const orpc = deepProxy([]) as Record<string, never>;
export const client = deepProxy([]) as Record<string, never>;
export type InferRouterOutputs<_T> = Record<string, Record<string, Record<string, unknown>>>;
export const emptyOrpcResult = emptyResult;
