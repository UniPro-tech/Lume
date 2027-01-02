import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { dayKey, formatPeriod } from "../../calendar";
import { TalkList } from "../../components/TalkList";
import { useCalendar } from "../../hooks/useCalendar";
import { useHall } from "../../hooks/useVenue";

export const Route = createFileRoute("/_hall/venue")({
  validateSearch: z.object({ event: z.uuid().optional().catch(undefined) }),
  component: VenuePage,
});

function VenuePage() {
  const { state } = useHall();
  const selected = Route.useSearch().event;
  const calendar = useCalendar(dayKey(new Date()));
  const events = (calendar.data ?? [])
    .filter((event) => !event.ended)
    .filter((event) => event.eventId !== state.eventId || !selected);
  return (
    <>
      {!calendar.isError && events.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <h2>会場一覧</h2>
            <span className="tag">{events.length + (selected ? 1 : 0)}件</span>
          </div>
          <div className="divide-y divide-line">
            {(selected
              ? [
                  {
                    eventId: selected,
                    eventName: state.eventName,
                    startsAt: state.schedule?.startsAt,
                    endsAt: state.schedule?.endsAt,
                    live: state.live,
                    ended: false,
                    hostName: state.schedule?.hostName ?? "",
                    mine: state.me.isHost,
                  },
                  ...events,
                ]
              : events
            ).map((event) => (
              <Link
                key={event.eventId}
                to="/venue"
                search={{ event: event.eventId }}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-subtle sm:px-5"
              >
                <span className="font-semibold wrap-anywhere">
                  {event.eventName}
                </span>
                <span className="text-muted">
                  {event.startsAt && event.endsAt
                    ? formatPeriod(event.startsAt, event.endsAt)
                    : event.live
                      ? "開催中"
                      : ""}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {!state.live && (
        <p className="sm:-mt-2.5">
          登壇登録を受付中です。イベントが始まると「配信」から参加できます。
        </p>
      )}
      <TalkList />
    </>
  );
}
