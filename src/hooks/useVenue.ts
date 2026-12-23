import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, useContext } from "react"
import { getComments, getVenue, runCommand, type Venue } from "../api"
import type { Operation } from "../model"

export function useVenue() {
  return useQuery({
    queryKey: ["venue"],
    queryFn: () => getVenue(),
    refetchInterval: ({ state }) => {
      if (state.data?.state === null) return false
      return state.data?.state?.live ? 2000 : 5000
    },
    refetchIntervalInBackground: true,
  })
}

export function useComments(eventId: string) {
  return useQuery({
    queryKey: ["comments", eventId],
    queryFn: () => getComments({ data: { eventId } }),
    refetchInterval: 1000,
    gcTime: 0,
  })
}

export function useActions(eventId: string) {
  const client = useQueryClient()
  const { mutateAsync, isPending, error, reset } = useMutation({
    mutationFn: async (operation: Operation) => {
      const result = await runCommand({ data: { eventId, operation } })
      if (result.error) throw new Error(result.error)
    },
    onSettled: async (_, __, operation) => {
      const refreshAll = operation.type === "sync"
      await Promise.all([
        operation.type !== "comment" && client.invalidateQueries({ queryKey: ["venue"] }),
        (refreshAll || operation.type === "comment") &&
          client.invalidateQueries({ queryKey: ["comments", eventId] }),
      ])
    },
  })
  return {
    run: (op: Operation) =>
      mutateAsync(op).then(
        () => true,
        () => false,
      ),
    busy: isPending,
    error: error?.message,
    reset,
  }
}

export type Actions = ReturnType<typeof useActions>

export const HallContext = createContext<{ state: Venue; actions: Actions } | null>(null)

export function useHall() {
  const hall = useContext(HallContext)
  if (!hall) throw new Error("会場の情報を取得できません")
  return hall
}
