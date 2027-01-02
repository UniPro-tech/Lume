import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Field } from "@base-ui/react/field";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import type { CalendarEvent } from "../api";
import { dayKey, formatPeriod, fromJapanTime, japanTime } from "../calendar";
import { useScheduleChange } from "../hooks/useCalendar";
import { EVENT_NAME_LIMIT, scheduleFields } from "../model";
import { DialogActions, DialogContent } from "./Dialogs";
import { HostAutocomplete } from "./HostAutocomplete";

type ScheduleProps = {
  day: string;
  event?: CalendarEvent;
  events: CalendarEvent[];
  onSaved: (day: string) => void;
};

export function ScheduleDialog({ day, event, events, onSaved }: ScheduleProps) {
  const [open, setOpen] = useState(false);
  const change = useScheduleChange((command) => {
    setOpen(false);
    if (command.type !== "delete")
      onSaved(command.fields.startsAt.slice(0, 10));
  });
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (change.isPending) return;
        if (value) change.reset();
        setOpen(value);
      }}
      disablePointerDismissal
    >
      {event ? (
        <Dialog.Trigger className="btn-quiet text-sm">
          <Pencil size={15} /> 編集
        </Dialog.Trigger>
      ) : (
        <Dialog.Trigger
          className="btn-primary"
          disabled={day < dayKey(new Date())}
        >
          <Plus size={18} /> イベントを設定
        </Dialog.Trigger>
      )}
      <DialogContent title={event ? "イベントの予定を編集" : "イベントを設定"}>
        <ScheduleForm day={day} event={event} events={events} change={change} />
      </DialogContent>
    </Dialog.Root>
  );
}

function suggestedStart(day: string) {
  const now = new Date();
  const evening = fromJapanTime(`${day}T19:00`);
  if (evening > now) return evening;
  const next = new Date(Math.ceil(now.getTime() / 1_800_000) * 1_800_000);
  return dayKey(next) === day ? next : now;
}

function ScheduleForm({
  day,
  event,
  events,
  change,
}: Omit<ScheduleProps, "onSaved"> & {
  change: ReturnType<typeof useScheduleChange>;
}) {
  const [message, setMessage] = useState("");
  const [start, setStart] = useState(() =>
    japanTime(event?.startsAt ?? suggestedStart(day)),
  );
  const [end, setEnd] = useState(() =>
    japanTime(
      event?.endsAt ?? new Date(fromJapanTime(start).getTime() + 3_600_000),
    ),
  );
  const startsAt = fromJapanTime(start);
  const endsAt = fromJapanTime(end);
  // 表示中の予定との重複は入力中にも知らせる。別の月や同時予約は DB で検査する。
  const conflict =
    start &&
    end &&
    startsAt < endsAt &&
    events.find(
      (other) =>
        other.eventId !== event?.eventId &&
        startsAt < other.endsAt &&
        other.startsAt < endsAt,
    );
  function moveStart(value: string) {
    const duration = endsAt.getTime() - startsAt.getTime();
    if (value.length === 16 && duration > 0)
      setEnd(japanTime(new Date(fromJapanTime(value).getTime() + duration)));
    setStart(value);
  }

  function clearError() {
    setMessage("");
    if (change.error) change.reset();
  }

  return (
    <form
      onChange={clearError}
      onSubmit={(e) => {
        e.preventDefault();
        if (change.isPending || conflict) return;
        const fields = scheduleFields.safeParse(
          Object.fromEntries(new FormData(e.currentTarget)),
        );
        if (!fields.success) return setMessage(fields.error.issues[0].message);
        setMessage("");
        change.mutate(
          event
            ? { type: "update", eventId: event.eventId, fields: fields.data }
            : { type: "create", fields: fields.data },
        );
      }}
    >
      <fieldset className="grid min-w-0 gap-4" disabled={change.isPending}>
        <Field.Root name="name">
          <Field.Label>イベント名</Field.Label>
          <Field.Control
            required
            maxLength={EVENT_NAME_LIMIT}
            defaultValue={event?.eventName}
            placeholder="例）春のLTイベント"
          />
        </Field.Root>
        <Field.Root name="startsAt">
          <div className="mb-1 flex items-center justify-between">
            <Field.Label>開始日時</Field.Label>
            <Button
              className="btn-quiet px-1 py-0.5 text-xs text-host underline underline-offset-4"
              onClick={() => moveStart(japanTime(new Date()))}
            >
              今から
            </Button>
          </div>
          <Field.Control
            required
            type="datetime-local"
            value={start}
            onValueChange={moveStart}
          />
        </Field.Root>
        <Field.Root name="endsAt">
          <Field.Label>終了日時</Field.Label>
          <Field.Control
            required
            type="datetime-local"
            value={end}
            onValueChange={setEnd}
          />
        </Field.Root>
        <HostAutocomplete current={event?.hostName} onChange={clearError} />
        {conflict ? (
          <p role="alert">
            「{conflict.eventName}」（
            {formatPeriod(conflict.startsAt, conflict.endsAt)}
            ）と時間が重なっています。
          </p>
        ) : (
          (message || change.error) && (
            <p role="alert">{message || change.error?.message}</p>
          )
        )}
        <DialogActions
          submitLabel={event ? "保存する" : "設定する"}
          disabled={!!conflict}
        />
      </fieldset>
    </form>
  );
}
