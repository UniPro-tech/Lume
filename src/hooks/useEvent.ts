import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect } from "react";
import {
  type Event,
  getComments,
  getCurrentEvent,
  getDanmaku,
  getView,
  runCommand,
} from "../api";
import type { Operation } from "../model";

type CommentHistory = Awaited<ReturnType<typeof getComments>>;
export type UserAction = Exclude<Operation, { type: "sync" }>;

export function useEventTitle(name: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = `Lume | ${name}`;
    return () => {
      document.title = previous;
    };
  }, [name]);
}

export function useEvent() {
  return useQuery({
    queryKey: ["event"],
    queryFn: ({ signal }) => getCurrentEvent({ signal }),
    gcTime: 0,
    refetchInterval: ({ state }) => {
      if (state.data?.state === null && !state.error) return false;
      return state.data?.state?.live ? 2000 : 5000;
    },
    refetchIntervalInBackground: true,
  });
}

export function useComments(eventId: string) {
  return useQuery({
    queryKey: ["comments", eventId],
    queryFn: async ({ client, queryKey, signal }) => {
      // 同一イベントのコメントは追記のみ。最初に履歴を読み、以降は新着だけを取得する。
      const history = client.getQueryData<CommentHistory>(queryKey) ?? [];
      const afterId = history.at(-1)?.id;
      const incoming = await getComments({
        data: { eventId, afterId },
        signal,
      });
      return incoming.length > 0 ? history.concat(incoming) : history;
    },
    refetchInterval: 1000,
    gcTime: 0,
  });
}

export function useView() {
  return useQuery({
    queryKey: ["view"],
    queryFn: ({ signal }) => getView({ signal }),
    refetchInterval: ({ state }) => (state.data?.live ? 2000 : 5000),
    refetchIntervalInBackground: true,
    gcTime: 0,
  });
}

export function useDanmaku(eventId: string) {
  return useQuery({
    queryKey: ["view", "danmaku", eventId],
    queryFn: ({ signal }) => getDanmaku({ data: { eventId }, signal }),
    refetchInterval: 1000,
    refetchIntervalInBackground: true,
    gcTime: 0,
  });
}

export function useActions(eventId: string) {
  const client = useQueryClient();
  const { mutateAsync, isPending, error, reset } = useMutation({
    mutationKey: ["event", eventId],
    mutationFn: async (operation: UserAction) => {
      const result = await runCommand({ data: { eventId, operation } });
      if (result.error) throw new Error(result.error);
    },
    onSettled: (_, __, operation) =>
      client.invalidateQueries({
        queryKey:
          operation.type === "comment" ? ["comments", eventId] : ["event"],
      }),
  });
  return {
    run: (op: UserAction) =>
      mutateAsync(op).then(
        () => true,
        () => false,
      ),
    busy: isPending,
    error: error?.message,
    reset,
  };
}

export type Actions = ReturnType<typeof useActions>;

export const HallContext = createContext<{
  state: Event;
  actions: Actions;
} | null>(null);

export function useHall() {
  const hall = useContext(HallContext);
  if (!hall) throw new Error("会場の情報を取得できません");
  return hall;
}
