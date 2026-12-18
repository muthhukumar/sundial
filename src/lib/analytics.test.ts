import { describe, expect, it } from "vitest";
import {
  buildDayMap,
  buildDayModel,
  buildPeriod,
  buildWeek,
  emptyDay,
  getDayStats,
  getLiveNow,
  hourBreakdown,
  secondsUpToTimeOfDay,
  weekComparison,
  weekdayBaseline,
} from "./analytics";
import { addDaysKey, dayKeyOf, parseDayKey, startOfWeekKey, weekdayIndexMon } from "./format";
import type { UsageEvent } from "./types";

const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) =>
  new Date(y, m - 1, d, h, min, s, 0).getTime();

const ev = (start: number, end: number, app: string): UsageEvent => ({ start, end, app });

describe("day building", () => {
  const events: UsageEvent[] = [
    ev(at(2026, 12, 18, 9, 0), at(2026, 12, 18, 9, 10), "org.mozilla.firefox"),
    ev(at(2026, 12, 18, 9, 11), at(2026, 12, 18, 9, 16), "org.mozilla.firefox"),
    ev(at(2026, 12, 18, 10, 0), at(2026, 12, 18, 10, 15), "com.superlogical.rex"),
    ev(at(2026, 12, 18, 10, 20), at(2026, 12, 18, 10, 30), "org.mozilla.firefox"),
  ];
  const today = "2026-12-18";
  const day = getDayStats(buildDayModel(events, at(2026, 12, 18, 12)), today);

  it("merges same-app gaps up to two minutes without including the gap", () => {
    expect(day.sessions).toHaveLength(3);
    expect(day.sessions[0].app).toBe("org.mozilla.firefox");
    expect(day.sessions[0].start).toBe(at(2026, 12, 18, 9, 0));
    expect(day.sessions[0].end).toBe(at(2026, 12, 18, 9, 16));
    expect(day.sessions[0].seconds).toBe(900);
    expect(day.sessions[1].app).toBe("com.superlogical.rex");
  });

  it("computes totals, shares and app breakdowns", () => {
    expect(day.totalSeconds).toBe(2400);
    expect(day.apps.map((a) => [a.app, a.seconds, a.sessions])).toEqual([
      ["org.mozilla.firefox", 1500, 2],
      ["com.superlogical.rex", 900, 1],
    ]);
    expect(day.apps[0].share).toBeCloseTo(0.625);
    expect(day.apps[0].longestSeconds).toBe(900);
  });

  it("computes switches, peak hour, hourly bins and edges", () => {
    expect(day.switches).toBe(2);
    expect(day.switchRate).toBeCloseTo(3);
    expect(day.peakHour).toBe(10);
    expect(day.hourly[9]).toBe(900);
    expect(day.hourly[10]).toBe(1500);
    expect(day.firstStart).toBe(at(2026, 12, 18, 9, 0));
    expect(day.lastEnd).toBe(at(2026, 12, 18, 10, 30));
    expect(day.nightSeconds).toBe(0);
    expect(day.longest?.app).toBe("org.mozilla.firefox");
  });

  it("is independent of input order and ignores invalid rows", () => {
    const shuffled = [...events].reverse().concat([ev(100, 100, "x"), ev(200, 100, "y"), ev(100, 200, "")]);
    const again = getDayStats(buildDayModel(shuffled, at(2026, 12, 18, 12)), today);
    expect(again.totalSeconds).toBe(day.totalSeconds);
    expect(again.switches).toBe(day.switches);
    expect(again.sessions).toHaveLength(3);
  });

  it("deduplicates overlapping slices of the same app", () => {
    const overlap = buildDayMap([
      ev(at(2026, 12, 18, 9, 0), at(2026, 12, 18, 9, 10), "a"),
      ev(at(2026, 12, 18, 9, 5), at(2026, 12, 18, 9, 12), "a"),
    ]).get(today)!;
    expect(overlap.totalSeconds).toBe(720);
  });

  it("splits events that cross local midnight", () => {
    const map = buildDayMap([ev(at(2026, 12, 17, 23, 50), at(2026, 12, 18, 0, 10), "org.mozilla.firefox")]);
    expect(map.get("2026-12-17")!.totalSeconds).toBe(600);
    expect(map.get("2026-12-18")!.totalSeconds).toBe(600);
    expect(map.get("2026-12-18")!.hourly[0]).toBe(600);
  });

  it("creates an empty day on demand and counts night hours", () => {
    const empty = emptyDay("2026-12-18");
    expect(empty.totalSeconds).toBe(0);
    expect(empty.peakHour).toBeNull();
    const late = buildDayMap([
      ev(at(2026, 12, 18, 23, 30), at(2026, 12, 18, 23, 50), "a"),
      ev(at(2026, 12, 18, 0, 10), at(2026, 12, 18, 0, 30), "a"),
    ]).get("2026-12-18")!;
    expect(late.nightSeconds).toBe(2400);
  });
});

describe("live state", () => {
  const day = buildDayMap([
    ev(at(2026, 12, 18, 19, 0), at(2026, 12, 18, 19, 20), "org.mozilla.firefox"),
  ]).get("2026-12-18")!;
  const events = [ev(at(2026, 12, 18, 19, 0), at(2026, 12, 18, 19, 20), "org.mozilla.firefox")];

  it("reports a running app for a fresh event", () => {
    const live = getLiveNow(events, day, at(2026, 12, 18, 19, 20, 20));
    expect(live.state).toBe("running");
    if (live.state === "running") {
      expect(live.app).toBe("org.mozilla.firefox");
      expect(live.start).toBe(at(2026, 12, 18, 19, 0));
      expect(live.seconds).toBeCloseTo(1220);
    }
  });

  it("reports idle after the grace window", () => {
    const live = getLiveNow(events, day, at(2026, 12, 18, 19, 30));
    expect(live.state).toBe("idle");
    if (live.state === "idle") {
      expect(live.lastApp).toBe("org.mozilla.firefox");
      expect(live.lastEnd).toBe(at(2026, 12, 18, 19, 20));
    }
  });
});

describe("hour and time-of-day helpers", () => {
  const day = buildDayMap([
    ev(at(2026, 12, 18, 9, 0), at(2026, 12, 18, 9, 10), "a"),
    ev(at(2026, 12, 18, 10, 0), at(2026, 12, 18, 10, 30), "b"),
  ]).get("2026-12-18")!;

  it("breaks an hour down by app", () => {
    const slices = hourBreakdown(day, 10);
    expect(slices).toEqual([{ app: "b", seconds: 1800, share: 1 }]);
    expect(hourBreakdown(day, 11)).toEqual([]);
  });

  it("measures time up to a clock time on another day", () => {
    expect(secondsUpToTimeOfDay(day, at(2026, 12, 19, 10, 15))).toBe(1500);
    expect(secondsUpToTimeOfDay(day, at(2026, 12, 19, 8, 0))).toBe(0);
    expect(secondsUpToTimeOfDay(day, at(2026, 12, 19, 12, 0))).toBe(2400);
  });
});

describe("weeks, baselines and periods", () => {
  const today = "2026-12-18";
  const events: UsageEvent[] = [
    ev(at(2026, 12, 14, 9, 0), at(2026, 12, 14, 11, 0), "a"), // Mon 2h
    ev(at(2026, 12, 16, 9, 0), at(2026, 12, 16, 10, 0), "b"), // Wed 1h
    ev(at(2026, 12, 18, 9, 0), at(2026, 12, 18, 10, 0), "a"), // Fri 1h
    ev(at(2026, 12, 11, 9, 0), at(2026, 12, 11, 11, 0), "a"), // prior Fri 2h
    ev(at(2026, 12, 4, 9, 0), at(2026, 12, 4, 10, 0), "a"), // prior Fri 1h
    ev(at(2026, 12, 10, 9, 0), at(2026, 12, 9, 10, 0), "a"), // invalid
  ];
  const model = buildDayModel(events, at(2026, 12, 18, 12));

  it("knows week boundaries", () => {
    expect(weekdayIndexMon("2026-12-18")).toBe(4);
    expect(startOfWeekKey("2026-12-18")).toBe("2026-12-14");
    expect(addDaysKey("2026-12-14", 6)).toBe("2026-12-20");
    expect(dayKeyOf(at(2026, 12, 18, 0, 0))).toBe(today);
  });

  it("builds a current week with elapsed-day averages", () => {
    const week = buildWeek(model, "2026-12-14", today);
    expect(week.keys).toEqual(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(week.elapsedDays).toBe(5);
    expect(week.activeDays).toBe(3);
    expect(week.totalSeconds).toBe(4 * 3600);
    expect(week.dailyAvgSeconds).toBeCloseTo((4 * 3600) / 5);
    expect(week.busiest?.totalSeconds).toBe(2 * 3600);
    expect(week.quietest?.totalSeconds).toBe(3600);
    expect(week.topApps[0]).toMatchObject({ app: "a", seconds: 3 * 3600 });
    expect(week.peakHour).toBe(9);
  });

  it("compares against the previous week's daily average", () => {
    const comparison = weekComparison(model, "2026-12-14", today);
    expect(comparison.previous.elapsedDays).toBe(7);
    expect(comparison.previous.totalSeconds).toBe(2 * 3600);
    const prevAvg = (2 * 3600) / 7;
    const curAvg = (4 * 3600) / 5;
    expect(comparison.deltaPct).toBeCloseTo(((curAvg - prevAvg) / prevAvg) * 100);
  });

  it("averages the same weekday over prior weeks with data", () => {
    const baseline = weekdayBaseline(model, "2026-12-18", today);
    expect(baseline?.count).toBe(2);
    expect(baseline?.avgSeconds).toBe(1.5 * 3600);
  });

  it("builds rolling periods and prior-period averages", () => {
    const week = buildPeriod(model, "7d", today);
    expect(week.keys).toHaveLength(7);
    expect(week.startKey).toBe("2026-12-12");
    expect(week.endKey).toBe(today);
    expect(week.totalSeconds).toBe(4 * 3600);
    expect(week.dailyAvgSeconds).toBeCloseTo((4 * 3600) / 7);
    expect(week.apps[0].app).toBe("a");
    expect(week.topSessions[0].seconds).toBe(2 * 3600);
    expect(week.weekdayAvg[0]).toBe(2 * 3600); // one Monday in 12–18 December
    expect(week.weekdayAvg[1]).toBe(0); // Tuesday had no data
    expect(week.weekdayAvg[4]).toBe(3600); // one Friday (today) in range
    expect(week.prevDailyAvgSeconds).toBeCloseTo((2 * 3600) / 7);
    expect(week.avgDeltaPct).toBeCloseTo((((4 * 3600) / 7 - (2 * 3600) / 7) / ((2 * 3600) / 7)) * 100);

    const month = buildPeriod(model, "28d", today);
    expect(month.keys).toHaveLength(28);
    const all = buildPeriod(model, "all", today);
    expect(all.startKey).toBe("2026-12-04");
    expect(all.avgDeltaPct).toBeNull();
    expect(all.dayCount).toBe(15);
    expect(parseDayKey(all.startKey).m).toBe(12);
  });

  it("handles empty periods without dividing by zero", () => {
    const emptyModel = buildDayModel([], at(2026, 12, 18, 12));
    const period = buildPeriod(emptyModel, "7d", today);
    expect(period.totalSeconds).toBe(0);
    expect(period.dailyAvgSeconds).toBe(0);
    expect(period.avgDeltaPct).toBeNull();
    expect(period.peakHour).toBeNull();
    expect(emptyModel.firstKey).toBeNull();
  });
});
