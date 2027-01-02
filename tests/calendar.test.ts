import { describe, expect, it } from "vitest";
import {
  dayKey,
  fromJapanTime,
  japanTime,
  monthDays,
  monthStart,
} from "../src/calendar";
import { scheduleCommand, scheduleFields } from "../src/model";

describe("イベントカレンダー", () => {
  it("年・月の境界をまたぐ日付と日本時間を扱う", () => {
    expect(monthStart("2028-01-31", 1)).toBe("2028-02-01");
    expect(monthStart("2028-01-01", -1)).toBe("2027-12-01");
    const days = monthDays("2028-02-29");
    expect(days[0]).toBe("2028-01-30");
    expect(days).toContain("2028-02-29");
    expect(days.at(-1)).toBe("2028-03-04");
    expect(monthDays("2027-01-01")).toHaveLength(42);
    const midnight = fromJapanTime("2028-03-01T00:00");
    expect(midnight.toISOString()).toBe("2028-02-29T15:00:00.000Z");
    expect(japanTime(midnight)).toBe("2028-03-01T00:00");
    expect(dayKey(new Date(midnight.getTime() - 1))).toBe("2028-02-29");
  });

  it("実在する日時を分単位で入力する", () => {
    const fields = {
      name: " 冬のLT ",
      startsAt: "2028-02-29T23:00",
      endsAt: "2028-03-01T00:00",
    };
    expect(scheduleFields.parse(fields).name).toBe("冬のLT");
    for (const endsAt of [
      fields.startsAt,
      "2028-02-29T22:59",
      "2028-02-30T10:00",
      "2028-03-01T00:00Z",
      "2028-03-01T24:00",
      "Invalid",
    ]) {
      expect(scheduleFields.safeParse({ ...fields, endsAt }).success).toBe(
        false,
      );
    }
  });

  it("主催者には @ 付き・なしのユーザー名を使い、内部 ID の指定は拒否する", () => {
    const fields = {
      name: "冬のLT",
      startsAt: "2028-02-29T23:00",
      endsAt: "2028-03-01T00:00",
    };
    for (const hostUser of [" @lt-speaker ", "lt-speaker"]) {
      expect(scheduleFields.parse({ ...fields, hostUser }).hostUser).toBe(
        "lt-speaker",
      );
    }
    expect(scheduleFields.parse({ ...fields, hostUser: "　" }).hostUser).toBe(
      "",
    );
    for (const hostUser of ["@", "@@name", "a b", "a@example.org", "a\0b"]) {
      expect(scheduleFields.safeParse({ ...fields, hostUser }).success).toBe(
        false,
      );
    }
    expect(
      scheduleCommand.safeParse({ type: "create", fields, hostId: "a" })
        .success,
    ).toBe(false);
    expect(
      scheduleCommand.safeParse({
        type: "create",
        fields: { ...fields, hostId: "a" },
      }).success,
    ).toBe(false);
  });
});
