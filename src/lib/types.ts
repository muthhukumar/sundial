export interface UsageEvent {
  /** Unix epoch milliseconds (local-day agnostic). */
  start: number;
  /** Unix epoch milliseconds. */
  end: number;
  /** macOS bundle identifier, e.g. org.mozilla.firefox. */
  app: string;
}

export interface UsageSnapshot {
  events: UsageEvent[];
  nowMs: number;
  generatedAtMs: number;
  sourcePath: string;
  dbModifiedMs: number | null;
}

export type LoadErrorCode =
  | "permission_denied"
  | "not_found"
  | "database_error"
  | "os_error"
  | "unknown";

export interface LoadError {
  code: LoadErrorCode;
  message: string;
  detail?: string | null;
}

export type AppView = "day" | "rhythm" | "insights";
export type Theme = "night" | "daylight";
export type PeriodKind = "7d" | "28d" | "all";
