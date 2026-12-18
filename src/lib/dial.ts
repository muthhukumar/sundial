import type { DayStats, Session } from "./analytics";
import { appColor, appName, OTHER_COLOR } from "./apps";

export interface DialLane {
  /** null means the combined "Other" lane. */
  app: string | null;
  label: string;
  /** CSS color value for the lane (follows the active palette). */
  color: string;
  sessions: Session[];
  totalSeconds: number;
}

export interface DialCenter {
  eyebrow: string;
  primary: string;
  secondary: string;
  /** Optional app color dot in front of the eyebrow. */
  color?: string;
}

/** Builds one lane per top app, plus a combined "Other" lane when needed. */
export function lanesForDay(day: DayStats, maxLanes = 5): DialLane[] {
  const top = day.apps.slice(0, maxLanes);
  const topIds = new Set(top.map((app) => app.app));
  const lanes: DialLane[] = top.map((app) => ({
    app: app.app,
    label: appName(app.app),
    color: appColor(app.app),
    sessions: day.sessions.filter((session) => session.app === app.app),
    totalSeconds: app.seconds,
  }));
  if (day.apps.length > maxLanes) {
    const others = day.apps.slice(maxLanes);
    lanes.push({
      app: null,
      label: "Other",
      color: OTHER_COLOR,
      sessions: day.sessions.filter((session) => !topIds.has(session.app)),
      totalSeconds: others.reduce((sum, app) => sum + app.seconds, 0),
    });
  }
  return lanes;
}
