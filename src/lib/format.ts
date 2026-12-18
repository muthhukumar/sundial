const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const WEEKDAYS_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export interface DateParts {
  y: number;
  /** 1-12 */
  m: number;
  d: number;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function parseDayKey(key: string): DateParts {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m, d };
}

export function dayKeyFromParts(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
}

export function dayKeyFromDate(date: Date): string {
  return dayKeyFromParts(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function dayKeyOf(ms: number): string {
  return dayKeyFromDate(new Date(ms));
}

export function dayRangeMs(key: string): { startMs: number; endMs: number } {
  const { y, m, d } = parseDayKey(key);
  return {
    startMs: new Date(y, m - 1, d).getTime(),
    endMs: new Date(y, m - 1, d + 1).getTime(),
  };
}

export function addDaysKey(key: string, days: number): string {
  const { y, m, d } = parseDayKey(key);
  const date = new Date(y, m - 1, d + days);
  return dayKeyFromDate(date);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndexMon(key: string): number {
  const { y, m, d } = parseDayKey(key);
  return (new Date(y, m - 1, d).getDay() + 6) % 7;
}

export function startOfWeekKey(key: string): string {
  return addDaysKey(key, -weekdayIndexMon(key));
}

export function fmtWeekday(key: string): string {
  return WEEKDAYS[weekdayIndexMon(key)];
}

export function fmtWeekdayShort(key: string): string {
  return WEEKDAYS_SHORT[weekdayIndexMon(key)];
}

export function fmtWeekdayPlural(key: string): string {
  return `${fmtWeekday(key)}s`;
}

export function fmtDayMonth(key: string): string {
  const { m, d } = parseDayKey(key);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function fmtMonthYear(year: number, monthIndex: number): string {
  return `${MONTHS[monthIndex]} ${year}`;
}

export function fmtMonthShort(monthIndex: number): string {
  return MONTHS_SHORT[monthIndex];
}

export function fmtOverlineDate(key: string): string {
  const { y, m, d } = parseDayKey(key);
  return `${fmtWeekday(key).toUpperCase()} · ${d} ${MONTHS[m - 1].toUpperCase()} ${y}`;
}

export function fmtDateUpper(key: string): string {
  const { y, m, d } = parseDayKey(key);
  return `${d} ${MONTHS[m - 1].toUpperCase()} ${y}`;
}

export function fmtLongDate(key: string, withYear = false): string {
  const { y, m, d } = parseDayKey(key);
  return `${fmtWeekday(key)}, ${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ""}`;
}

export function fmtDateShort(key: string): string {
  const { m, d } = parseDayKey(key);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

function rangeText(startKey: string, endKey: string, months: readonly string[], withYear: boolean): string {
  const a = parseDayKey(startKey);
  const b = parseDayKey(endKey);
  if (startKey === endKey) {
    return `${a.d} ${months[a.m - 1]}${withYear ? ` ${a.y}` : ""}`;
  }
  if (a.y === b.y && a.m === b.m) {
    return `${a.d}–${b.d} ${months[b.m - 1]}${withYear ? ` ${b.y}` : ""}`;
  }
  if (a.y === b.y) {
    return `${a.d} ${months[a.m - 1]} – ${b.d} ${months[b.m - 1]}${withYear ? ` ${b.y}` : ""}`;
  }
  return `${a.d} ${months[a.m - 1]} ${a.y} – ${b.d} ${months[b.m - 1]} ${b.y}`;
}

/** "14–20 December 2026" style range for week headers. */
export function fmtWeekRange(startKey: string, endKey: string): string {
  return rangeText(startKey, endKey, MONTHS, true);
}

/** "21 November – 18 December 2026" style range for period headers. */
export function fmtDateRange(startKey: string, endKey: string): string {
  return rangeText(startKey, endKey, MONTHS, true);
}

export function fmtTime(ms: number): string {
  const date = new Date(ms);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** "09:05–09:41", or a single time when both ends fall in the same minute. */
export function fmtTimeRange(startMs: number, endMs: number): string {
  const start = fmtTime(startMs);
  const end = fmtTime(endMs);
  return start === end ? start : `${start}–${end}`;
}

export function fmtHourLabel(hour: number): string {
  return `${pad2(hour)}:00`;
}

export function fmtHourRange(hour: number): string {
  return `${fmtHourLabel(hour)}–${fmtHourLabel((hour + 1) % 24)}`;
}

/** Human duration rounded to the nearest minute, e.g. "5h 39m", "42m", "<1m". */
export function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes <= 0) return "<1m";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/** Coarse duration for chart axes: "2h", "1.5h", "45m". */
export function fmtDurationAxis(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0m";
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  const rounded = Math.round(hours * 2) / 2;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export function fmtPct(share: number): string {
  if (!Number.isFinite(share) || share <= 0) return "0%";
  const pct = share * 100;
  if (pct > 0 && pct < 0.5) return "<1%";
  return `${Math.round(pct)}%`;
}

export function fmtPctDelta(pct: number): string {
  const rounded = Math.round(Math.abs(pct));
  return `${rounded}%`;
}

export function fmtNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export interface MonthCell {
  key: string;
  day: number;
  inMonth: boolean;
}

/** 6-week calendar grid starting on Monday. */
export function monthGrid(year: number, monthIndex: number): MonthCell[] {
  const first = new Date(year, monthIndex, 1);
  const firstWeekday = (first.getDay() + 6) % 7;
  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(year, monthIndex, 1 - firstWeekday + i);
    cells.push({
      key: dayKeyFromDate(date),
      day: date.getDate(),
      inMonth: date.getMonth() === monthIndex,
    });
  }
  return cells;
}

export const MONDAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"] as const;
export const WEEKDAY_SHORT = WEEKDAYS_SHORT;
export const WEEKDAY_NAMES = WEEKDAYS;

export interface PulseCell {
  key: string;
  day: number;
  inRange: boolean;
}

export interface PulseWeek {
  weekStartKey: string;
  cells: PulseCell[];
}

/** Groups a date range into Monday-first week rows for the pulse calendar. */
export function pulseWeeks(startKey: string, endKey: string): PulseWeek[] {
  const weeks: PulseWeek[] = [];
  const firstWeek = startOfWeekKey(startKey);
  let cursor = firstWeek;
  let guard = 0;
  while (cursor <= endKey && guard++ < 80) {
    const cells: PulseCell[] = [];
    for (let i = 0; i < 7; i++) {
      const key = addDaysKey(cursor, i);
      cells.push({ key, day: parseDayKey(key).d, inRange: key >= startKey && key <= endKey });
    }
    weeks.push({ weekStartKey: cursor, cells });
    cursor = addDaysKey(cursor, 7);
  }
  return weeks;
}
