import { Button } from "@base-ui/react/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { dayKey, formatPeriod } from "@/calendar";
import { ScheduleDialog } from "@/components/ScheduleDialog";
import { TalkList } from "@/components/TalkList";
import { useUpcomingEvents } from "@/hooks/useCalendar";
import { useHall } from "@/hooks/useEvent";

export const Route = createFileRoute("/_hall/events")({
  validateSearch: z.object({ event: z.uuid().optional().catch(undefined) }),
  component: EventsPage,
});

function EventsPage() {
  const { state } = useHall();
  const selected = Route.useSearch().event;
  const upcoming = useUpcomingEvents(!selected);
  const events = upcoming.data ?? [];
  const today = dayKey(new Date());
  return (
    <>
      {!selected && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-[clamp(1.3rem,3vw,1.7rem)]">
                イベント一覧
              </h1>
              <p className="mt-1 text-xs sm:text-sm">日本時間（JST）</p>
            </div>
            <ScheduleDialog day={today} events={events} onSaved={() => {}} />
          </div>
          {upcoming.isError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2"
            >
              予定を取得できませんでした。
              <Button onClick={() => upcoming.refetch()}>再読み込み</Button>
            </div>
          )}
          <section className="panel" aria-busy={upcoming.isFetching}>
            {upcoming.isFetching && (
              <p className="px-4 py-3">読み込み中...</p>
            )}
            {upcoming.isSuccess && events.length === 0 && (
              <p className="px-4 py-3">開催予定のイベントはありません</p>
            )}
            <div className="divide-y divide-line">
              {events.map((event) => (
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
                    {formatPeriod(event.startsAt, event.endsAt)}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
      {selected && !state.live && (
        <p className="sm:-mt-2.5">
          登壇登録を受付中です。イベントが始まると「会場」から参加できます。
        </p>
      )}
      {selected && <TalkList />}
    </>
  );
}
