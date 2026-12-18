import { describe, expect, it } from "vitest";
import { buildDayMap, buildDayModel, buildPeriod, emptyDay, getDayStats } from "./analytics";
import { comparisonPhrase, daySignals, insightSignals } from "./signals";
import type { UsageEvent } from "./types";

const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) =>
  new Date(y, m - 1, d, h, min, s, 0).getTime();
const ev = (start: number, end: number, app: string): UsageEvent => ({ start, end, app });

describe("signals", () => {
  const today = "2026-12-18";
  const events: UsageEvent[] = [
    ev(at(2026, 12, 17, 9, 0), at(2026, 12, 17, 10, 0), "org.mozilla.firefox"),
    ev(at(2026, 12, 17, 10, 0), at(2026, 12, 17, 11, 0), "com.superlogical.rex"),
    ev(at(2026, 12, 18, 9, 0), at(2026, 12, 18, 10, 30), "org.mozilla.firefox"),
    ev(at(2026, 12, 11, 9, 0), at(2026, 12, 11, 12, 0), "org.mozilla.firefox"),
    ev(at(2026, 12, 4, 9, 0), at(2026, 12, 4, 11, 0), "org.mozilla.firefox"),
  ];
  const model = buildDayModel(events, at(2026, 12, 18, 11));
  const todayDay = getDayStats(model, today);

  it("uses neutral comparison wording", () => {
    expect(comparisonPhrase(0.2)).toBe("about the same as");
    expect(comparisonPhrase(-12.4)).toBe("12% lighter than");
    expect(comparisonPhrase(9.6)).toBe("10% fuller than");
    expect(comparisonPhrase(-0.6)).toBe("about the same as");
  });

  it("describes today against yesterday by the same clock time", () => {
    const signals = daySignals(todayDay, model, today, at(2026, 12, 18, 11, 0), true);
    expect(signals.map((s) => s.id)).toEqual(["peak", "pace", "rhythm", "night"]);
    const pace = signals.find((s) => s.id === "pace")!;
    // yesterday by 11:00 = 2h; today = 1h30m → 25% lighter
    expect(pace.body).toContain("25% lighter than yesterday by this time");
    expect(pace.body).toContain("2h");
    const peak = signals.find((s) => s.id === "peak")!;
    expect(peak.body).toContain("09:00");
    expect(peak.body).toContain("10:00");
  });

  it("describes past days against recent same weekdays", () => {
    const past = getDayStats(model, "2026-12-11");
    const signals = daySignals(past, model, today, at(2026, 12, 18, 11, 0), false);
    const baseline = signals.find((s) => s.id === "baseline")!;
    expect(baseline.title).toBe("Recent Fridays");
    // 3h on Dec 11 vs baseline 2h (Dec 4 only; Dec 18 is the selected day itself? no baseline looks back from 11th)
    expect(baseline.body).toContain("50% fuller than");
    expect(baseline.body).toContain("1 Friday with data");
  });

  it("returns nothing for a day with no data", () => {
    const empty = emptyDay(today);
    expect(daySignals(empty, model, today, at(2026, 12, 18, 11), true)).toEqual([]);
  });

  it("builds insight signals for a period", () => {
    const period = buildPeriod(model, "7d", today);
    const signals = insightSignals(period);
    expect(signals.length).toBeGreaterThanOrEqual(3);
    expect(signals.find((s) => s.id === "peak")).toBeTruthy();
    expect(signals.find((s) => s.id === "pace")?.body).toContain("previous seven days");
    expect(signals.find((s) => s.id === "night")?.body).toContain("Almost no screen time");
    expect(insightSignals(buildPeriod(buildDayModel([], at(2026, 12, 18, 11)), "7d", today))).toEqual([]);
  });
});
