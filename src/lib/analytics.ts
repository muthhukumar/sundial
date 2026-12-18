import type { PeriodKind, UsageEvent } from "./types";
import {
  addDaysKey,
  dayKeyFromDate,
  dayKeyOf,
  parseDayKey,
  startOfWeekKey,
  weekdayIndexMon,
} from "./format";

/** Gaps of up to two minutes with no other app in between stay part of one stretch. */
export const SESSION_MERGE_GAP_MS = 2 * 60 * 1000;
const DAY_GUARD_SLICES = 400;

export interface Session {
  id: string;
  app: string;
  /** Start of the stretch (local-day clipped). */
  start: number;
  /** End of the stretch (local-day clipped). */
  end: number;
  /** Active seconds, excluding quiet gaps that were folded into the stretch. */
  seconds: number;
  dayKey: string;
}

export interface AppTotal {
  app: string;
  seconds: number;
  sessions: number;
  share: number;
  longestSeconds: number;
  longestId: string | null;
  firstStart: number;
  lastEnd: number;
}

export interface DayStats {
  key: string;
  startMs: number;
  endMs: number;
  sessions: Session[];
  apps: AppTotal[];
  totalSeconds: number;
  switches: number;
  /** Switches per active hour. */
  switchRate: number;
  longest: Session | null;
  /** 24 local-hour bins, in seconds. */
  hourly: number[];
  peakHour: number | null;
  firstStart: number | null;
  lastEnd: number | null;
  /** Seconds between 23:00 and 05:59. */
  nightSeconds: number;
  fragments: number;
}

export interface DayModel {
  days: Map<string, DayStats>;
  firstKey: string | null;
  lastKey: string | null;
  todayKey: string;
  eventCount: number;
}

export type LiveState =
  | {
      state: "running";
      app: string;
      start: number;
      seconds: number;
      lastEventEnd: number;
    }
  | {
      state: "idle";
      lastEnd: number | null;
      lastApp: string | null;
    };

export type HourlySlice = { app: string; seconds: number; share: number };

export interface WeekTopApp {
  app: string;
  seconds: number;
  share: number;
}

export interface WeekStats {
  weekStartKey: string;
  keys: string[];
  days: DayStats[];
  totalSeconds: number;
  activeDays: number;
  elapsedDays: number;
  dailyAvgSeconds: number;
  busiest: DayStats | null;
  quietest: DayStats | null;
  peakHour: number | null;
  hourly: number[];
  switches: number;
  switchRate: number;
  nightSeconds: number;
  topApps: WeekTopApp[];
}

export interface WeekComparison {
  current: WeekStats;
  previous: WeekStats;
  deltaPct: number | null;
}

export interface PeriodStats {
  kind: PeriodKind;
  startKey: string;
  endKey: string;
  keys: string[];
  days: DayStats[];
  dayCount: number;
  activeDays: number;
  totalSeconds: number;
  dailyAvgSeconds: number;
  hourly: number[];
  peakHour: number | null;
  weekdayTotals: number[];
  weekdayCounts: number[];
  weekdayAvg: number[];
  apps: AppTotal[];
  topSessions: Session[];
  longest: Session | null;
  switches: number;
  switchRate: number;
  nightSeconds: number;
  prevDailyAvgSeconds: number | null;
  avgDeltaPct: number | null;
  busiestDay: DayStats | null;
  quietestActiveDay: DayStats | null;
}

interface Slice {
  start: number;
  end: number;
}

function compareAppId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function localDayBoundsFromMs(ms: number): { key: string; startMs: number; endMs: number } {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  return {
    key: dayKeyFromPartsLocal(y, m + 1, day),
    startMs: new Date(y, m, day).getTime(),
    endMs: new Date(y, m, day + 1).getTime(),
  };
}

function dayKeyFromPartsLocal(y: number, m: number, d: number): string {
  return dayKeyFromDate(new Date(y, m - 1, d));
}

function addIntervalToHourly(hourly: number[], hourBounds: number[], start: number, end: number): void {
  let cursor = start;
  let guard = 0;
  while (cursor < end && guard++ < 30) {
    // Latest hour boundary at or before the cursor.
    let lo = 0;
    let hi = 23;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (hourBounds[mid] <= cursor) lo = mid;
      else hi = mid - 1;
    }
    const next = Math.min(end, hourBounds[lo + 1]);
    if (next <= cursor) break;
    hourly[lo] += (next - cursor) / 1000;
    cursor = next;
  }
}

function buildDayFromSlices(key: string, appSlices: Map<string, Slice[]>): DayStats {
  const { y, m, d } = parseDayKey(key);
  const startMs = new Date(y, m - 1, d).getTime();
  const endMs = new Date(y, m - 1, d + 1).getTime();
  const hourBounds = Array.from({ length: 25 }, (_, h) => new Date(y, m - 1, d, h).getTime());
  const hourly = new Array<number>(24).fill(0);
  const pieces: Array<Slice & { app: string; seconds: number }> = [];

  for (const [app, raw] of appSlices) {
    if (!raw.length) continue;
    const sorted = [...raw].sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: Slice[] = [];
    for (const slice of sorted) {
      const last = merged[merged.length - 1];
      if (last && slice.start <= last.end) {
        if (slice.end > last.end) last.end = slice.end;
      } else {
        merged.push({ start: slice.start, end: slice.end });
      }
    }
    for (const piece of merged) {
      pieces.push({
        app,
        start: piece.start,
        end: piece.end,
        seconds: (piece.end - piece.start) / 1000,
      });
      addIntervalToHourly(hourly, hourBounds, piece.start, piece.end);
    }
  }

  pieces.sort(
    (a, b) => a.start - b.start || a.end - b.end || compareAppId(a.app, b.app),
  );

  const sessions: Session[] = [];
  for (const piece of pieces) {
    const prev = sessions[sessions.length - 1];
    if (
      prev &&
      prev.app === piece.app &&
      piece.start >= prev.start &&
      piece.start - prev.end <= SESSION_MERGE_GAP_MS
    ) {
      prev.end = Math.max(prev.end, piece.end);
      prev.seconds += piece.seconds;
    } else {
      sessions.push({
        id: `${piece.app}@${piece.start}-${sessions.length}`,
        app: piece.app,
        start: piece.start,
        end: piece.end,
        seconds: piece.seconds,
        dayKey: key,
      });
    }
  }

  const appAcc = new Map<
    string,
    { seconds: number; sessions: number; longestSeconds: number; longestId: string | null; firstStart: number; lastEnd: number }
  >();
  for (const session of sessions) {
    let acc = appAcc.get(session.app);
    if (!acc) {
      acc = {
        seconds: 0,
        sessions: 0,
        longestSeconds: 0,
        longestId: null,
        firstStart: session.start,
        lastEnd: session.end,
      };
      appAcc.set(session.app, acc);
    }
    acc.seconds += session.seconds;
    acc.sessions += 1;
    if (session.seconds > acc.longestSeconds) {
      acc.longestSeconds = session.seconds;
      acc.longestId = session.id;
    }
    if (session.start < acc.firstStart) acc.firstStart = session.start;
    if (session.end > acc.lastEnd) acc.lastEnd = session.end;
  }

  let totalSeconds = 0;
  for (const acc of appAcc.values()) totalSeconds += acc.seconds;

  const apps: AppTotal[] = [...appAcc.entries()]
    .map(([app, acc]) => ({
      app,
      seconds: acc.seconds,
      sessions: acc.sessions,
      share: totalSeconds > 0 ? acc.seconds / totalSeconds : 0,
      longestSeconds: acc.longestSeconds,
      longestId: acc.longestId,
      firstStart: acc.firstStart,
      lastEnd: acc.lastEnd,
    }))
    .sort((a, b) => b.seconds - a.seconds || compareAppId(a.app, b.app));

  let switches = 0;
  for (let i = 1; i < sessions.length; i++) {
    if (sessions[i].app !== sessions[i - 1].app) switches += 1;
  }

  let longest: Session | null = null;
  for (const session of sessions) {
    if (!longest || session.seconds > longest.seconds) longest = session;
  }

  let peakHour: number | null = null;
  let peakValue = 0;
  for (let h = 0; h < 24; h++) {
    if (hourly[h] > peakValue) {
      peakValue = hourly[h];
      peakHour = h;
    }
  }

  let nightSeconds = hourly[23];
  for (let h = 0; h < 6; h++) nightSeconds += hourly[h];

  return {
    key,
    startMs,
    endMs,
    sessions,
    apps,
    totalSeconds,
    switches,
    switchRate: totalSeconds > 0 ? switches / (totalSeconds / 3600) : 0,
    longest,
    hourly,
    peakHour,
    firstStart: sessions.length ? Math.min(...sessions.map((s) => s.start)) : null,
    lastEnd: sessions.length ? Math.max(...sessions.map((s) => s.end)) : null,
    nightSeconds,
    fragments: sessions.filter((s) => s.seconds < 120).length,
  };
}

export function emptyDay(key: string): DayStats {
  return buildDayFromSlices(key, new Map());
}

/** Splits raw Screen Time events at local midnights and folds them into day stats. */
export function buildDayMap(events: UsageEvent[], extraKeys: string[] = []): Map<string, DayStats> {
  const grouped = new Map<string, Map<string, Slice[]>>();
  for (const event of events) {
    if (!event || !Number.isFinite(event.start) || !Number.isFinite(event.end) || event.end <= event.start || !event.app) {
      continue;
    }
    let cursor = event.start;
    let guard = 0;
    while (cursor < event.end && guard++ < DAY_GUARD_SLICES) {
      const bounds = localDayBoundsFromMs(cursor);
      const sliceEnd = Math.min(event.end, bounds.endMs);
      if (sliceEnd <= cursor) break;
      let byApp = grouped.get(bounds.key);
      if (!byApp) {
        byApp = new Map();
        grouped.set(bounds.key, byApp);
      }
      let slices = byApp.get(event.app);
      if (!slices) {
        slices = [];
        byApp.set(event.app, slices);
      }
      slices.push({ start: cursor, end: sliceEnd });
      cursor = sliceEnd;
    }
  }
  for (const key of extraKeys) {
    if (!grouped.has(key)) grouped.set(key, new Map());
  }
  const result = new Map<string, DayStats>();
  for (const key of [...grouped.keys()].sort()) {
    result.set(key, buildDayFromSlices(key, grouped.get(key) ?? new Map()));
  }
  return result;
}

export function buildDayModel(events: UsageEvent[], nowMs: number): DayModel {
  const todayKey = dayKeyOf(nowMs);
  const days = buildDayMap(events, [todayKey]);
  const usageKeys = [...days.keys()].filter((key) => (days.get(key)?.totalSeconds ?? 0) > 0).sort();
  return {
    days,
    firstKey: usageKeys[0] ?? null,
    lastKey: usageKeys[usageKeys.length - 1] ?? null,
    todayKey,
    eventCount: events.length,
  };
}

export function getDayStats(model: DayModel, key: string): DayStats {
  return model.days.get(key) ?? emptyDay(key);
}

/** What is on screen right now, inferred from the most recent Screen Time row. */
export function getLiveNow(
  events: UsageEvent[],
  today: DayStats,
  nowMs: number,
  graceMs = 90_000,
): LiveState {
  let latest: UsageEvent | null = null;
  for (const event of events) {
    if (!event || event.end <= event.start || !event.app) continue;
    if (!latest || event.end > latest.end || (event.end === latest.end && event.start >= latest.start)) {
      latest = event;
    }
  }
  if (!latest) return { state: "idle", lastEnd: null, lastApp: null };
  if (nowMs - latest.end > graceMs) {
    return { state: "idle", lastEnd: latest.end, lastApp: latest.app };
  }
  const matching = today.sessions
    .filter((s) => s.app === latest.app && s.start <= latest.end && s.end + 1000 >= latest.end)
    .sort((a, b) => b.end - a.end)[0];
  const extra = Math.max(0, nowMs - latest.end) / 1000;
  if (matching) {
    return {
      state: "running",
      app: latest.app,
      start: matching.start,
      seconds: matching.seconds + extra,
      lastEventEnd: latest.end,
    };
  }
  const start = Math.max(latest.start, today.startMs);
  const seconds = Math.max(0, (Math.min(nowMs, latest.end) - start) / 1000) + extra;
  return { state: "running", app: latest.app, start, seconds, lastEventEnd: latest.end };
}

export function sessionSecondsInWindow(session: Session, startMs: number, endMs: number): number {
  const span = session.end - session.start;
  if (span <= 0) return 0;
  const overlap = Math.min(session.end, endMs) - Math.max(session.start, startMs);
  if (overlap <= 0) return 0;
  if (overlap >= span - 1) return session.seconds;
  return session.seconds * (overlap / span);
}

export function hourWindow(day: DayStats, hour: number): { startMs: number; endMs: number } {
  const { y, m, d } = parseDayKey(day.key);
  return {
    startMs: new Date(y, m - 1, d, hour).getTime(),
    endMs: new Date(y, m - 1, d, hour + 1).getTime(),
  };
}

/** App mix inside one local hour of a day. */
export function hourBreakdown(day: DayStats, hour: number): HourlySlice[] {
  const { startMs, endMs } = hourWindow(day, hour);
  const byApp = new Map<string, number>();
  let total = 0;
  for (const session of day.sessions) {
    const seconds = sessionSecondsInWindow(session, startMs, endMs);
    if (seconds <= 0) continue;
    byApp.set(session.app, (byApp.get(session.app) ?? 0) + seconds);
    total += seconds;
  }
  return [...byApp.entries()]
    .map(([app, seconds]) => ({ app, seconds, share: total > 0 ? seconds / total : 0 }))
    .filter((slice) => slice.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds || compareAppId(a.app, b.app));
}

function aggregateApps(days: DayStats[]): AppTotal[] {
  const acc = new Map<
    string,
    { seconds: number; sessions: number; longestSeconds: number; longestId: string | null; firstStart: number; lastEnd: number }
  >();
  for (const day of days) {
    for (const session of day.sessions) {
      let row = acc.get(session.app);
      if (!row) {
        row = {
          seconds: 0,
          sessions: 0,
          longestSeconds: 0,
          longestId: null,
          firstStart: session.start,
          lastEnd: session.end,
        };
        acc.set(session.app, row);
      }
      row.seconds += session.seconds;
      row.sessions += 1;
      if (session.seconds > row.longestSeconds) {
        row.longestSeconds = session.seconds;
        row.longestId = session.id;
      }
      if (session.start < row.firstStart) row.firstStart = session.start;
      if (session.end > row.lastEnd) row.lastEnd = session.end;
    }
  }
  let total = 0;
  for (const row of acc.values()) total += row.seconds;
  return [...acc.entries()]
    .map(([app, row]) => ({
      app,
      seconds: row.seconds,
      sessions: row.sessions,
      share: total > 0 ? row.seconds / total : 0,
      longestSeconds: row.longestSeconds,
      longestId: row.longestId,
      firstStart: row.firstStart,
      lastEnd: row.lastEnd,
    }))
    .sort((a, b) => b.seconds - a.seconds || compareAppId(a.app, b.app));
}

function maxAndMinActiveDay(days: DayStats[]): { busiest: DayStats | null; quietest: DayStats | null } {
  let busiest: DayStats | null = null;
  let quietest: DayStats | null = null;
  for (const day of days) {
    if (day.totalSeconds <= 0) continue;
    if (!busiest || day.totalSeconds > busiest.totalSeconds) busiest = day;
    if (!quietest || day.totalSeconds < quietest.totalSeconds) quietest = day;
  }
  return { busiest, quietest };
}

function peakHourOf(hourly: number[]): number | null {
  let peak: number | null = null;
  let value = 0;
  for (let h = 0; h < 24; h++) {
    if (hourly[h] > value) {
      value = hourly[h];
      peak = h;
    }
  }
  return peak;
}

export function buildWeek(model: DayModel, weekStartKey: string, todayKey: string): WeekStats {
  const keys = Array.from({ length: 7 }, (_, i) => addDaysKey(weekStartKey, i));
  const days = keys.map((key) => getDayStats(model, key));
  const elapsedDays = keys.filter((key) => key <= todayKey).length;
  let totalSeconds = 0;
  let switches = 0;
  let nightSeconds = 0;
  const hourly = new Array<number>(24).fill(0);
  const appSeconds = new Map<string, number>();
  for (const day of days) {
    totalSeconds += day.totalSeconds;
    switches += day.switches;
    nightSeconds += day.nightSeconds;
    for (let h = 0; h < 24; h++) hourly[h] += day.hourly[h];
    for (const app of day.apps) appSeconds.set(app.app, (appSeconds.get(app.app) ?? 0) + app.seconds);
  }
  const { busiest, quietest } = maxAndMinActiveDay(days);
  return {
    weekStartKey,
    keys,
    days,
    totalSeconds,
    activeDays: days.filter((day) => day.totalSeconds > 0).length,
    elapsedDays,
    dailyAvgSeconds: elapsedDays > 0 ? totalSeconds / elapsedDays : 0,
    busiest,
    quietest,
    peakHour: peakHourOf(hourly),
    hourly,
    switches,
    switchRate: totalSeconds > 0 ? switches / (totalSeconds / 3600) : 0,
    nightSeconds,
    topApps: [...appSeconds.entries()]
      .map(([app, seconds]) => ({ app, seconds, share: totalSeconds > 0 ? seconds / totalSeconds : 0 }))
      .sort((a, b) => b.seconds - a.seconds || compareAppId(a.app, b.app)),
  };
}

export function weekComparison(model: DayModel, weekStartKey: string, todayKey: string): WeekComparison {
  const current = buildWeek(model, weekStartKey, todayKey);
  const previous = buildWeek(model, addDaysKey(weekStartKey, -7), todayKey);
  const prevAvg = previous.dailyAvgSeconds;
  return {
    current,
    previous,
    deltaPct: prevAvg > 0 ? ((current.dailyAvgSeconds - prevAvg) / prevAvg) * 100 : null,
  };
}

/** Average total for the same weekday over the previous four weeks that have data. */
export function weekdayBaseline(
  model: DayModel,
  key: string,
  todayKey: string,
): { avgSeconds: number; count: number } | null {
  let total = 0;
  let count = 0;
  for (let week = 1; week <= 4; week++) {
    const priorKey = addDaysKey(key, -7 * week);
    if (priorKey > todayKey) continue;
    const day = getDayStats(model, priorKey);
    if (day.totalSeconds > 0) {
      total += day.totalSeconds;
      count += 1;
    }
  }
  return count > 0 ? { avgSeconds: total / count, count } : null;
}

/** Active seconds on a day up to a local time-of-day taken from referenceMs. */
export function secondsUpToTimeOfDay(day: DayStats, referenceMs: number): number {
  const ref = new Date(referenceMs);
  const { y, m, d } = parseDayKey(day.key);
  const boundary = new Date(
    y,
    m - 1,
    d,
    ref.getHours(),
    ref.getMinutes(),
    ref.getSeconds(),
    ref.getMilliseconds(),
  ).getTime();
  if (boundary <= day.startMs) return 0;
  if (boundary >= day.endMs) return day.totalSeconds;
  let total = 0;
  for (const session of day.sessions) {
    total += sessionSecondsInWindow(session, day.startMs, boundary);
  }
  return total;
}

export function buildPeriod(model: DayModel, kind: PeriodKind, todayKey: string): PeriodStats {
  const endKey = todayKey;
  const count = kind === "7d" ? 7 : kind === "28d" ? 28 : 0;
  let startKey: string;
  if (kind === "all") {
    startKey = model.firstKey && model.firstKey < todayKey ? model.firstKey : todayKey;
  } else {
    startKey = addDaysKey(todayKey, -(count - 1));
  }
  const keys: string[] = [];
  if (kind === "all") {
    let cursor = startKey;
    let guard = 0;
    while (cursor <= endKey && guard++ < 2000) {
      keys.push(cursor);
      cursor = addDaysKey(cursor, 1);
    }
  } else {
    for (let i = 0; i < count; i++) keys.push(addDaysKey(startKey, i));
  }
  const days = keys.map((key) => getDayStats(model, key));
  const dayCount = keys.length;

  const hourly = new Array<number>(24).fill(0);
  const weekdayTotals = new Array<number>(7).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  let totalSeconds = 0;
  let activeDays = 0;
  let switches = 0;
  let nightSeconds = 0;
  for (const day of days) {
    totalSeconds += day.totalSeconds;
    if (day.totalSeconds > 0) activeDays += 1;
    switches += day.switches;
    nightSeconds += day.nightSeconds;
    for (let h = 0; h < 24; h++) hourly[h] += day.hourly[h];
    const wd = weekdayIndexMon(day.key);
    weekdayTotals[wd] += day.totalSeconds;
    weekdayCounts[wd] += 1;
  }

  const apps = aggregateApps(days);
  const topSessions = days
    .flatMap((day) => day.sessions)
    .sort((a, b) => b.seconds - a.seconds || a.start - b.start)
    .slice(0, 8);
  const { busiest, quietest } = maxAndMinActiveDay(days);
  const dailyAvgSeconds = dayCount > 0 ? totalSeconds / dayCount : 0;

  let prevDailyAvgSeconds: number | null = null;
  let avgDeltaPct: number | null = null;
  if (kind !== "all" && count > 0) {
    let prevTotal = 0;
    for (let i = 1; i <= count; i++) {
      const key = addDaysKey(startKey, -i);
      prevTotal += getDayStats(model, key).totalSeconds;
    }
    prevDailyAvgSeconds = prevTotal / count;
    if (prevTotal > 0) avgDeltaPct = ((dailyAvgSeconds - prevDailyAvgSeconds) / prevDailyAvgSeconds) * 100;
  }

  return {
    kind,
    startKey,
    endKey,
    keys,
    days,
    dayCount,
    activeDays,
    totalSeconds,
    dailyAvgSeconds,
    hourly,
    peakHour: peakHourOf(hourly),
    weekdayTotals,
    weekdayCounts,
    weekdayAvg: weekdayTotals.map((total, i) => (weekdayCounts[i] > 0 ? total / weekdayCounts[i] : 0)),
    apps,
    topSessions,
    longest: topSessions[0] ?? null,
    switches,
    switchRate: totalSeconds > 0 ? switches / (totalSeconds / 3600) : 0,
    nightSeconds,
    prevDailyAvgSeconds,
    avgDeltaPct,
    busiestDay: busiest,
    quietestActiveDay: quietest,
  };
}
