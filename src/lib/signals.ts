import {
  getDayStats,
  secondsUpToTimeOfDay,
  weekdayBaseline,
  type DayModel,
  type DayStats,
  type PeriodStats,
} from "./analytics";
import {
  addDaysKey,
  fmtDuration,
  fmtHourLabel,
  fmtPct,
  fmtWeekday,
  fmtWeekdayPlural,
  WEEKDAY_NAMES,
} from "./format";

export interface Signal {
  id: string;
  icon: string;
  title: string;
  body: string;
}

/** Neutral comparison wording: less time is lighter, more time is fuller. */
export function comparisonPhrase(pct: number): string {
  if (Math.abs(pct) < 1) return "about the same as";
  const rounded = Math.max(1, Math.round(Math.abs(pct)));
  return pct < 0 ? `${rounded}% lighter than` : `${rounded}% fuller than`;
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm;
}

export function daySignals(
  day: DayStats,
  model: DayModel,
  todayKey: string,
  clockMs: number,
  isToday: boolean,
): Signal[] {
  const out: Signal[] = [];
  if (day.totalSeconds <= 0) return out;

  if (day.peakHour !== null) {
    const next = (day.peakHour + 1) % 24;
    out.push({
      id: "peak",
      icon: "clock",
      title: "Peak hour",
      body: `Most screen time fell between ${fmtHourLabel(day.peakHour)} and ${fmtHourLabel(next)} — ${fmtDuration(day.hourly[day.peakHour])}.`,
    });
  }

  if (isToday) {
    const yesterday = getDayStats(model, addDaysKey(todayKey, -1));
    if (yesterday.totalSeconds > 0) {
      const yesterdayThen = secondsUpToTimeOfDay(yesterday, clockMs);
      if (yesterdayThen >= 60) {
        const pct = ((day.totalSeconds - yesterdayThen) / yesterdayThen) * 100;
        const same = Math.abs(pct) < 1;
        out.push({
          id: "pace",
          icon: pct <= 0 ? "arrow-down-right" : "arrow-up-right",
          title: "Yesterday by now",
          body: `${fmtDuration(day.totalSeconds)} so far — ${comparisonPhrase(pct)} yesterday by this time${same ? "." : ` (${fmtDuration(yesterdayThen)}).`}`,
        });
      }
    }
  } else {
    const baseline = weekdayBaseline(model, day.key, todayKey);
    if (baseline) {
      const pct = ((day.totalSeconds - baseline.avgSeconds) / baseline.avgSeconds) * 100;
      const same = Math.abs(pct) < 1;
      const noun = plural(baseline.count, fmtWeekday(day.key), fmtWeekdayPlural(day.key));
      out.push({
        id: "baseline",
        icon: pct <= 0 ? "arrow-down-right" : "arrow-up-right",
        title: `Recent ${fmtWeekdayPlural(day.key)}`,
        body: `${fmtDuration(day.totalSeconds)} — ${comparisonPhrase(pct)} your average of the last ${baseline.count} ${noun} with data${same ? "." : ` (${fmtDuration(baseline.avgSeconds)}).`}`,
      });
    }
  }

  const avgSession = day.totalSeconds / day.sessions.length;
  out.push({
    id: "rhythm",
    icon: "activity",
    title: "Session rhythm",
    body: `${fmtDuration(avgSession)} average stretch across ${day.sessions.length} ${plural(day.sessions.length, "session", "sessions")}; ${day.fragments} lasted under two minutes.`,
  });

  out.push({
    id: "night",
    icon: "moon-star",
    title: "Night hours",
    body:
      day.nightSeconds > 0
        ? `${fmtDuration(day.nightSeconds)} between 11pm and 6am, ${fmtPct(day.nightSeconds / day.totalSeconds)} of the day.`
        : "No screen time between 11pm and 6am.",
  });

  return out.slice(0, 4);
}

export function insightSignals(period: PeriodStats): Signal[] {
  const out: Signal[] = [];
  if (period.totalSeconds <= 0) return out;

  if (period.peakHour !== null) {
    const peakSeconds = period.hourly[period.peakHour];
    out.push({
      id: "peak",
      icon: "clock",
      title: "Peak hour",
      body: `Most screen time lands in the ${fmtHourLabel(period.peakHour)} hour — ${fmtDuration(peakSeconds)}, ${fmtPct(peakSeconds / period.totalSeconds)} of tracked time.`,
    });
  }

  if (period.avgDeltaPct !== null && period.prevDailyAvgSeconds !== null) {
    const windowLabel = period.kind === "7d" ? "seven days" : "four weeks";
    const same = Math.abs(period.avgDeltaPct) < 1;
    out.push({
      id: "pace",
      icon: period.avgDeltaPct <= 0 ? "arrow-down-right" : "arrow-up-right",
      title: "Pace",
      body: `${fmtDuration(period.dailyAvgSeconds)} a day — ${comparisonPhrase(period.avgDeltaPct)} the previous ${windowLabel}${same ? "." : ` (${fmtDuration(period.prevDailyAvgSeconds)} a day).`}`,
    });
  }

  const activeWeekdays = period.weekdayAvg
    .map((avgSeconds, index) => ({ avgSeconds, index, count: period.weekdayCounts[index] }))
    .filter((row) => row.count > 0 && row.avgSeconds > 0);
  if (activeWeekdays.length >= 2) {
    const sorted = [...activeWeekdays].sort((a, b) => b.avgSeconds - a.avgSeconds);
    const fullest = sorted[0];
    const quietest = sorted[sorted.length - 1];
    out.push({
      id: "weekday",
      icon: "activity",
      title: "Weekday shape",
      body: `${WEEKDAY_NAMES[fullest.index]}s carry the most screen time on average (${fmtDuration(fullest.avgSeconds)}); ${WEEKDAY_NAMES[quietest.index]}s the least (${fmtDuration(quietest.avgSeconds)}).`,
    });
  }

  out.push({
    id: "night",
    icon: "moon-star",
    title: "Night hours",
    body:
      period.nightSeconds > 315
        ? `${fmtDuration(period.nightSeconds)} between 11pm and 6am — ${fmtPct(period.nightSeconds / period.totalSeconds)} of tracked time.`
        : "Almost no screen time between 11pm and 6am.",
  });

  return out;
}
