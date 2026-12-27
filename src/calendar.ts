// カレンダーと datetime-local は端末のタイムゾーンによらず日本時間で扱う。
export function fromJapanTime(value: string) {
  return new Date(`${value}:00+09:00`);
}

export function japanTime(date: Date) {
  return new Date(date.getTime() + 9 * 60 * 60_000).toISOString().slice(0, 16);
}

export function dayKey(date: Date) {
  return japanTime(date).slice(0, 10);
}

export function shiftDay(day: string, offset: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function monthStart(day: string, offset = 0) {
  const date = new Date(day);
  date.setUTCMonth(date.getUTCMonth() + offset, 1);
  return date.toISOString().slice(0, 10);
}

export function monthDays(day: string) {
  const first = monthStart(day);
  const start = shiftDay(first, -new Date(first).getUTCDay());
  const last = shiftDay(monthStart(first, 1), -1);
  const count = new Date(first).getUTCDay() + new Date(last).getUTCDate();
  return Array.from({ length: Math.ceil(count / 7) * 7 }, (_, i) =>
    shiftDay(start, i),
  );
}

const dateLabel = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  month: "long",
  day: "numeric",
  weekday: "short",
});

export function formatPeriod(startsAt: Date, endsAt: Date) {
  const start = japanTime(startsAt);
  const end = japanTime(endsAt);
  const endDay =
    start.slice(0, 10) === end.slice(0, 10)
      ? ""
      : `${dateLabel.format(endsAt)} `;
  return `${dateLabel.format(startsAt)} ${start.slice(11)} 〜 ${endDay}${end.slice(11)}`;
}
