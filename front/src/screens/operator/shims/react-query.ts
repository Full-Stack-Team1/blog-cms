// 화면에 필요한 만큼만 흉내 낸 작은 대체
import { useCallback, useEffect, useState } from "react";

// Tiny stand-in for @tanstack/react-query (#128). Enough for the copied operator
// screens: it runs queryFn once per key and keeps the answer in memory.
export type QueryKey = readonly unknown[];

type QueryFn = (context: { pageParam?: unknown; queryKey: QueryKey }) => unknown;

interface QueryOptions {
  enabled?: boolean;
  initialPageParam?: unknown;
  queryFn?: QueryFn;
  queryKey?: QueryKey;
  select?: (data: unknown) => unknown;
}

const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();
const keyOf = (queryKey: QueryKey = []) => JSON.stringify(queryKey);
const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

const useCacheVersion = () => {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
};

const useFetched = (options: QueryOptions, wrap: (value: unknown) => unknown) => {
  useCacheVersion();
  const key = keyOf(options.queryKey);
  const enabled = options.enabled !== false && typeof options.queryFn === "function";
  const has = cache.has(key);
  const { queryFn, queryKey = [], initialPageParam } = options;
  useEffect(() => {
    if (!enabled || has || !queryFn) {
      return;
    }
    Promise.resolve(queryFn({ pageParam: initialPageParam, queryKey }))
      .catch(() => undefined)
      .then((value) => {
        cache.set(key, wrap(value));
        notify();
      });
  });
  const raw = cache.get(key);
  const data = raw === undefined || !options.select ? raw : options.select(raw);
  const isPending = enabled && !has;
  return {
    data,
    error: null,
    isError: false,
    isFetching: isPending,
    isLoading: isPending,
    isPending,
    isRefetching: false,
    isSuccess: has,
    refetch: async () => ({ data }),
    status: has ? "success" : "pending",
  };
};

export const useQuery = (options: QueryOptions) => useFetched(options, (value) => value);

export const useSuspenseQuery = useQuery;

export const useInfiniteQuery = (options: QueryOptions) => ({
  ...useFetched(options, (value) => ({ pageParams: [options.initialPageParam], pages: [value] })),
  fetchNextPage: async () => undefined,
  hasNextPage: false,
  isFetchingNextPage: false,
});

interface MutationOptions {
  mutationFn?: (variables: unknown) => unknown;
  onError?: (error: unknown, variables: unknown, context: unknown) => unknown;
  onMutate?: (variables: unknown) => unknown;
  onSettled?: (data: unknown, error: unknown, variables: unknown, context: unknown) => unknown;
  onSuccess?: (data: unknown, variables: unknown, context: unknown) => unknown;
}

export const useMutation = (options: MutationOptions = {}) => {
  const [isPending, setPending] = useState(false);
  const [data, setData] = useState<unknown>(undefined);
  const mutateAsync = useCallback(
    async (variables?: unknown, extra: MutationOptions = {}) => {
      setPending(true);
      const context = await options.onMutate?.(variables);
      try {
        const result = await options.mutationFn?.(variables);
        setData(result);
        await options.onSuccess?.(result, variables, context);
        await extra.onSuccess?.(result, variables, context);
        await options.onSettled?.(result, null, variables, context);
        await extra.onSettled?.(result, null, variables, context);
        return result;
      } catch (error) {
        await options.onError?.(error, variables, context);
        await extra.onError?.(error, variables, context);
        throw error;
      } finally {
        setPending(false);
      }
    },
    [options],
  );
  const mutate = useCallback(
    (variables?: unknown, extra?: MutationOptions) => {
      mutateAsync(variables, extra).catch(() => undefined);
    },
    [mutateAsync],
  );
  return {
    data,
    error: null,
    isError: false,
    isIdle: !isPending,
    isPending,
    isSuccess: data !== undefined,
    mutate,
    mutateAsync,
    reset: () => setData(undefined),
    variables: undefined,
  };
};

const dropMatching = (filter?: { queryKey?: QueryKey }) => {
  const prefix = keyOf(filter?.queryKey).slice(0, -1);
  for (const key of [...cache.keys()]) {
    if (!filter?.queryKey || key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
  notify();
};

const queryClient = {
  cancelQueries: async () => undefined,
  fetchQuery: async (options: QueryOptions) => options.queryFn?.({ queryKey: options.queryKey ?? [] }),
  getQueryData: (queryKey: QueryKey) => cache.get(keyOf(queryKey)),
  invalidateQueries: async (filter?: { queryKey?: QueryKey }) => dropMatching(filter),
  prefetchQuery: async () => undefined,
  refetchQueries: async (filter?: { queryKey?: QueryKey }) => dropMatching(filter),
  removeQueries: (filter?: { queryKey?: QueryKey }) => dropMatching(filter),
  setQueryData: (queryKey: QueryKey, value: unknown) => {
    const key = keyOf(queryKey);
    cache.set(key, typeof value === "function" ? value(cache.get(key)) : value);
    notify();
  },
};

export const useQueryClient = () => queryClient;
export const keepPreviousData = <T,>(previous: T) => previous;
export const skipToken = Symbol("skipToken");
