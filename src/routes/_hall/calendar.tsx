import { Button } from "@base-ui/react/button";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Trash2,
  UserRound,
} from "lucide-react";
import { useContext, useState } from "react";
import type { CalendarEvent } from "@/api";
import {
  dayKey,
  formatPeriod,
  fromJapanTime,
  japanTime,
  monthDays,
  monthStart,
} from "@/calendar";
import { ConfirmAction } from "@/components/Dialogs";
import { ScheduleDialog } from "@/components/ScheduleDialog";
import { useCalendar, useScheduleChange } from "@/hooks/useCalendar";
import { HallContext, useEventTitle } from "@/hooks/useEvent";

export const Route = createFileRoute("/_hall/calendar")({
  component: CalendarPage,
});

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

function dayLabel(day: string) {
  const date = new Date(day);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日（${weekdays[date.getUTCDay()]}）`;
}

function eventsOn(day: string, events: CalendarEvent[]) {
  const start = fromJapanTime(`${day}T00:00`).getTime();
  return events.filter(
    (event) =>
      event.startsAt.getTime() < start + 86_400_000 &&
      event.endsAt.getTime() > start,
  );
}

function CalendarPage() {
  useEventTitle("イベントカレンダー");
  const signedIn = useContext(HallContext) !== null;
  const today = dayKey(new Date());
  const [day, setDay] = useState(today);
  const days = monthDays(day);
  const calendar = useCalendar(days[0]);
  const events = calendar.data ?? [];
  const selected = eventsOn(day, events);
  const month = day.slice(0, 7);
  const others = events.filter(
    (event) =>
      dayKey(event.startsAt).startsWith(month) && !selected.includes(event),
  );
  const cancel = useScheduleChange();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[clamp(1.3rem,3vw,1.7rem)]">
            イベントカレンダー
          </h1>
          <p className="mt-1 text-xs sm:text-sm">日本時間（JST）</p>
        </div>
        {signedIn && (
          <ScheduleDialog day={day} events={events} onSaved={setDay} />
        )}
      </div>
      {calendar.isError && (
        <div role="alert" className="flex items-center justify-between gap-2">
          予定を取得できませんでした。
          <Button onClick={() => calendar.refetch()}>再読み込み</Button>
        </div>
      )}
      {cancel.error && <p role="alert">{cancel.error.message}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
        <section
          className="panel"
          aria-label="月間カレンダー"
          aria-busy={calendar.isFetching}
        >
          <div className="panel-heading">
            <h2 aria-live="polite">
              {day.slice(0, 4)}年{Number(day.slice(5, 7))}月
            </h2>
            <div className="flex items-center gap-1">
              <Button className="mr-1 py-1.5" onClick={() => setDay(today)}>
                今日
              </Button>
              <Button
                className="btn-quiet"
                aria-label="前の月"
                onClick={() => setDay(monthStart(day, -1))}
              >
                <ChevronLeft size={18} />
              </Button>
              <Button
                className="btn-quiet"
                aria-label="次の月"
                onClick={() => setDay(monthStart(day, 1))}
              >
                <ChevronRight size={18} />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 bg-[#fcfcfa] text-center text-xs font-semibold text-muted">
            {weekdays.map((label) => (
              <span
                key={label}
                className="py-2 first:text-live last:text-[#35669c]"
              >
                {label}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px border-t border-line bg-line">
            {days.map((date) => (
              <Day
                key={date}
                day={date}
                events={eventsOn(date, events)}
                selected={date === day}
                today={today === date}
                outside={!date.startsWith(month)}
                onClick={() => setDay(date)}
              />
            ))}
          </div>
        </section>
        <div className="grid min-w-0 gap-4">
          <section className="panel" aria-label="選択した日のイベント">
            <div className="panel-heading">
              <h2>{dayLabel(day)}</h2>
              <span className="tag">{selected.length}件</span>
            </div>
            {selected.length === 0 && (
              <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
                <CalendarDays size={28} className="text-muted" />
                <p className="text-sm">
                  {calendar.isPending
                    ? "読み込み中…"
                    : calendar.isError
                      ? "予定を確認できません"
                      : "この日のイベントはありません"}
                </p>
                {signedIn && day < today && (
                  <small>過去の日付には設定できません。</small>
                )}
              </div>
            )}
            <div className="divide-y divide-line">
              {selected.map((event) => (
                <article key={event.eventId} className="grid gap-2 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-muted">
                    <Clock3 size={15} />{" "}
                    {formatPeriod(event.startsAt, event.endsAt)}
                    {event.live && (
                      <span className="tag bg-live-soft text-live">開催中</span>
                    )}
                    {event.ended && (
                      <span className="tag">
                        {event.closed ? "終了" : "未開催"}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg wrap-anywhere">{event.eventName}</h3>
                  {signedIn && (
                    <p className="flex items-center gap-1.5 text-sm wrap-anywhere">
                      <UserRound className="shrink-0" size={15} /> 司会：
                      {event.hostName}
                      {event.mine && (
                        <span className="tag bg-host-soft text-host">自分</span>
                      )}
                    </p>
                  )}
                  {signedIn && !event.ended && (
                    <Link
                      to="/events"
                      search={{ event: event.eventId }}
                      className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white hover:bg-[#454542]"
                    >
                      会場を開く <ArrowRight size={16} />
                    </Link>
                  )}
                  {signedIn && event.mine && !event.live && !event.closed && (
                    <div className="flex justify-between">
                      <ScheduleDialog
                        day={day}
                        event={event}
                        events={events}
                        onSaved={setDay}
                      />
                      <ConfirmAction
                        className="btn-quiet text-sm text-live"
                        disabled={cancel.isPending}
                        heading="イベントの予定を取り消す"
                        description={`「${event.eventName}」の予定を取り消しますか？ このイベントの登壇登録もすべて削除されます。`}
                        confirmLabel="取り消す"
                        onConfirm={() =>
                          cancel.mutate({
                            type: "delete",
                            eventId: event.eventId,
                          })
                        }
                      >
                        <Trash2 size={15} /> 取り消し
                      </ConfirmAction>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
          {others.length > 0 && (
            <section className="panel">
              <div className="panel-heading">
                <h2>同じ月のほかのイベント</h2>
              </div>
              <div className="divide-y divide-line">
                {others.map((event) => (
                  <Button
                    key={event.eventId}
                    className="w-full justify-between rounded-none border-0 px-4 py-3 text-left"
                    onClick={() => setDay(dayKey(event.startsAt))}
                  >
                    <span className="min-w-0">
                      <small className="block">
                        {formatPeriod(event.startsAt, event.endsAt)}
                      </small>
                      <span className="block truncate">{event.eventName}</span>
                    </span>
                    <ChevronRight className="shrink-0 text-muted" size={16} />
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function Day({
  day,
  events,
  selected,
  today,
  outside,
  onClick,
}: {
  day: string;
  events: CalendarEvent[];
  selected: boolean;
  today: boolean;
  outside: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={`${dayLabel(day)}　${events.length}件`}
      aria-current={today ? "date" : undefined}
      aria-pressed={selected}
      data-outside={outside}
      onClick={onClick}
      className="h-13 min-w-0 flex-col justify-start gap-1 rounded-none border-0 px-1 py-1.5 text-xs font-medium data-[outside=true]:bg-[#fafaf8] data-[outside=true]:text-[#93928c] aria-pressed:bg-[#fff9e2] aria-pressed:ring-2 aria-pressed:ring-gold aria-pressed:ring-inset focus-visible:z-10 sm:h-23 sm:items-start sm:px-1.5 sm:text-sm"
    >
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-full ${today ? "bg-ink font-bold text-white" : ""}`}
      >
        {Number(day.slice(-2))}
      </span>
      {events.length > 0 && (
        <span className="flex gap-0.5 sm:hidden" aria-hidden="true">
          {events.slice(0, 3).map((event) => (
            <span
              key={event.eventId}
              className={`size-1.5 rounded-full ${event.live ? "bg-live" : event.ended ? "bg-muted" : "bg-[#d6a213]"}`}
            />
          ))}
        </span>
      )}
      {events.slice(0, 2).map((event, index) => (
        <span
          key={event.eventId}
          className={`hidden w-full truncate rounded px-1 py-0.5 text-left text-xs sm:block ${event.live ? "bg-live-soft text-live" : event.ended ? "bg-subtle text-muted" : "bg-host-soft text-host"}`}
        >
          {index === 1 && events.length > 2
            ? `ほか${events.length - 1}件`
            : `${dayKey(event.startsAt) === day ? japanTime(event.startsAt).slice(11) : "継続"} ${event.eventName}`}
        </span>
      ))}
    </Button>
  );
}
