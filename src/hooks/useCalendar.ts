import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCalendar,
  getHostCandidates,
  getUpcomingEvents,
  updateCalendar,
} from "../api";
import type { ScheduleCommand } from "../model";

export function useCalendar(from: string) {
  return useQuery({
    queryKey: ["calendar", from],
    queryFn: ({ signal }) => getCalendar({ data: { from }, signal }),
    refetchInterval: 10_000,
    gcTime: 0,
  });
}

export function useUpcomingEvents(enabled: boolean) {
  return useQuery({
    queryKey: ["calendar", "upcoming"],
    queryFn: ({ signal }) => getUpcomingEvents({ signal }),
    enabled,
    refetchInterval: 10_000,
    gcTime: 0,
  });
}

export function useHostCandidates(open: boolean) {
  return useQuery({
    queryKey: ["hostCandidates"],
    queryFn: ({ signal }) => getHostCandidates({ signal }),
    enabled: open,
    gcTime: 0,
  });
}

export function useScheduleChange(onSuccess?: (data: ScheduleCommand) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (data: ScheduleCommand) => {
      const result = await updateCalendar({ data });
      if (result.error) throw new Error(result.error);
    },
    onSuccess: (_, data) => onSuccess?.(data),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["calendar"] }),
        client.invalidateQueries({ queryKey: ["event"] }),
      ]),
  });
}
