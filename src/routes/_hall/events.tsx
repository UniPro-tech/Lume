import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { dayKey, formatPeriod } from "@/calendar";
import { ScheduleDialog } from "@/components/ScheduleDialog";
import { TalkList } from "@/components/TalkList";
import { useCalendar } from "@/hooks/useCalendar";
import { useHall } from "@/hooks/useEvent";

export const Route = createFileRoute("/_hall/events")({
  validateSearch: z.object({ event: z.uuid().optional().catch(undefined) }),
  component: EventsPage,
});

function EventsPage() {
  const { state } = useHall();
  const selected = Route.useSearch().event;
  const calendar = useCalendar(dayKey(new Date()));
  const events = (calendar.data ?? [])
    .filter((event) => !event.ended)
    .filter((event) => event.eventId !== state.eventId || !selected);
  const today = dayKey(new Date());
  return (
    <>
      {!selected && !calendar.isError && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-[clamp(1.3rem,3vw,1.7rem)]">
                イベントカレンダー
              </h1>
              <p className="mt-1 text-xs sm:text-sm">日本時間（JST）</p>
            </div>
            <ScheduleDialog day={today} events={events} onSaved={() => {}} />
          </div>
          <section className="panel">
            <div className="divide-y divide-line">
              {events.length > 0 ? (
                <div className="grid justify-items-center gap-1.5 px-4 py-19 text-center">
                  <span className="text-muted">イベントはありません。</span>
                </div>
              ) : (
                events.map((event) => (
                  <Link
                    key={event.eventId}
                    to="/events"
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
                ))
              )}
            </div>
          </section>
        </>
      )}
      {!state.live && (
        <p className="sm:-mt-2.5">
          登壇登録を受付中です。イベントが始まると「会場」から参加できます。
        </p>
      )}
      {selected && <TalkList />}
    </>
  );
}
