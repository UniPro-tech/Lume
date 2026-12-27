import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { TalkList } from "../../components/TalkList";
import { useHall } from "../../hooks/useVenue";

export const Route = createFileRoute("/_hall/venue")({
  validateSearch: z.object({ event: z.uuid().optional().catch(undefined) }),
  component: VenuePage,
});

function VenuePage() {
  const { state } = useHall();
  return (
    <>
      {!state.live && (
        <p className="sm:-mt-2.5">
          登壇登録を受付中です。大会が始まると「配信」から参加できます。
        </p>
      )}
      <TalkList />
    </>
  );
}
