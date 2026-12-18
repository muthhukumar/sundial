import { describe, expect, it } from "vitest";
import {
  addDaysKey,
  dayRangeMs,
  fmtDateRange,
  fmtDuration,
  fmtDurationAxis,
  fmtLongDate,
  fmtOverlineDate,
  fmtPct,
  fmtTime,
  fmtTimeRange,
  fmtWeekRange,
  monthGrid,
  pulseWeeks,
  startOfWeekKey,
  weekdayIndexMon,
} from "./format";

describe("formatting", () => {
  it("formats human durations", () => {
    expect(fmtDuration(0)).toBe("0m");
    expect(fmtDuration(20)).toBe("<1m");
    expect(fmtDuration(30)).toBe("1m");
    expect(fmtDuration(60)).toBe("1m");
    expect(fmtDuration(3600)).toBe("1h");
    expect(fmtDuration(5 * 3600 + 39 * 60)).toBe("5h 39m");
    expect(fmtDuration(3599)).toBe("1h");
    expect(fmtDurationAxis(5400)).toBe("1.5h");
    expect(fmtDurationAxis(1800)).toBe("30m");
  });

  it("formats dates and ranges in en-GB style", () => {
    expect(fmtTime(new Date(2026, 11, 18, 9, 5).getTime())).toBe("09:05");
    expect(fmtTimeRange(new Date(2026, 11, 18, 9, 5, 10).getTime(), new Date(2026, 11, 18, 9, 5, 40).getTime())).toBe("09:05");
    expect(fmtTimeRange(new Date(2026, 11, 18, 9, 5).getTime(), new Date(2026, 11, 18, 9, 41).getTime())).toBe("09:05–09:41");
    expect(fmtOverlineDate("2026-12-18")).toBe("FRIDAY · 18 DECEMBER 2026");
    expect(fmtLongDate("2026-12-18")).toBe("Friday, 18 December");
    expect(fmtWeekRange("2026-12-14", "2026-12-20")).toBe("14–20 December 2026");
    expect(fmtDateRange("2026-11-21", "2026-12-18")).toBe("21 November – 18 December 2026");
    expect(fmtDateRange("2025-12-28", "2026-01-03")).toBe("28 December 2025 – 3 January 2026");
  });

  it("formats shares", () => {
    expect(fmtPct(0)).toBe("0%");
    expect(fmtPct(0.001)).toBe("<1%");
    expect(fmtPct(0.54)).toBe("54%");
    expect(fmtPct(1)).toBe("100%");
  });

  it("handles dates across month and year boundaries", () => {
    expect(addDaysKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekdayIndexMon("2026-12-14")).toBe(0);
    expect(startOfWeekKey("2026-12-20")).toBe("2026-12-14");
    const range = dayRangeMs("2026-12-18");
    expect(new Date(range.startMs).getDate()).toBe(18);
    expect(new Date(range.endMs).getDate()).toBe(19);
  });

  it("builds Monday-first month grids", () => {
    const cells = monthGrid(2026, 11); // December 2026
    expect(cells).toHaveLength(42);
    expect(cells[0].key).toBe("2026-11-30");
    expect(cells[0].inMonth).toBe(false);
    const firstInMonth = cells.find((c) => c.inMonth)!;
    expect(firstInMonth).toMatchObject({ key: "2026-12-01", day: 1 });
    expect(cells[41].inMonth).toBe(false);
  });

  it("groups pulse cells into weeks", () => {
    const weeks = pulseWeeks("2026-12-14", "2026-12-20");
    expect(weeks).toHaveLength(1);
    expect(weeks[0].cells.map((c) => c.key)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(weeks[0].cells.every((c) => c.inRange)).toBe(true);
    const partial = pulseWeeks("2026-12-17", "2026-12-22");
    expect(partial).toHaveLength(2);
    expect(partial[0].cells.filter((c) => c.inRange).map((c) => c.key)).toEqual([
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });
});
