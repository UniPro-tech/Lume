import { useQuery } from "@tanstack/react-query";
import { checkSsoConfigured } from "@/api";

export function useSsoConfigured() {
  return useQuery({
    queryKey: ["sso-configured"],
    queryFn: ({ signal }) => checkSsoConfigured({ signal }),
    gcTime: 0,
    refetchInterval: ({ state }) => {
      if (state.data === null) return false;
      return 2000;
    },
    refetchIntervalInBackground: true,
  });
}
