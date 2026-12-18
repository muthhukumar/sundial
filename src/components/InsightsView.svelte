<script lang="ts">
  import Icon from "./Icon.svelte";
  import AppIcon from "./AppIcon.svelte";
  import { buildPeriod, type DayModel, type Session } from "../lib/analytics";
  import { appColor, appName } from "../lib/apps";
  import {
    fmtDateRange,
    fmtDateShort,
    fmtDuration,
    fmtHourLabel,
    fmtHourRange,
    fmtPct,
    fmtTimeRange,
    fmtWeekdayShort,
    parseDayKey,
    pulseWeeks,
    WEEKDAY_NAMES,
    WEEKDAY_SHORT,
  } from "../lib/format";
  import { insightSignals } from "../lib/signals";
  import type { PeriodKind } from "../lib/types";

  interface Props {
    model: DayModel;
    todayKey: string;
    onselectday: (key: string) => void;
  }

  let { model, todayKey, onselectday }: Props = $props();

  const PERIODS: Array<{ id: PeriodKind; label: string; title: string }> = [
    { id: "7d", label: "7 days", title: "Last seven days" },
    { id: "28d", label: "4 weeks", title: "Last four weeks" },
    { id: "all", label: "All", title: "All recorded time" },
  ];
  const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
  const HOUR_TICKS = new Set([0, 6, 12, 18]);

  let period = $state<PeriodKind>("28d");
  let selectedApp = $state<string | null>(null);
  let hoveredHour = $state<number | null>(null);
  let hoveredPulseKey = $state<string | null>(null);
  let inspectorEl = $state<HTMLElement | null>(null);

  const stats = $derived(buildPeriod(model, period, todayKey));
  const title = $derived(
    period === "7d" ? "Seven days in focus" : period === "28d" ? "Four weeks in focus" : "The full record",
  );
  const rangeLabel = $derived(fmtDateRange(stats.startKey, stats.endKey));
  const signals = $derived(insightSignals(stats));
  const selectedTotal = $derived(
    selectedApp ? (stats.apps.find((app) => app.app === selectedApp) ?? null) : null,
  );

  const dayByKey = $derived(new Map(stats.days.map((day) => [day.key, day] as const)));
  const maxHourSeconds = $derived(Math.max(1, ...stats.hourly));
  const maxDaySeconds = $derived(Math.max(1, ...stats.days.map((day) => day.totalSeconds)));

  const pulseRows = $derived.by(() =>
    pulseWeeks(stats.startKey, stats.endKey).map((week) => ({
      weekStartKey: week.weekStartKey,
      cells: week.cells.map((cell) => {
        const day = cell.inRange ? dayByKey.get(cell.key) : undefined;
        return {
          ...cell,
          seconds: day?.totalSeconds ?? 0,
        };
      }),
    })),
  );

  const hoveredPulseSeconds = $derived(
    hoveredPulseKey ? (dayByKey.get(hoveredPulseKey)?.totalSeconds ?? 0) : 0,
  );
  const pulseMeta = $derived.by(() => {
    if (hoveredPulseKey) {
      return `${fmtWeekdayShort(hoveredPulseKey)} ${parseDayKey(hoveredPulseKey).d} · ${fmtDuration(hoveredPulseSeconds)}`;
    }
    return `${stats.activeDays} active ${stats.activeDays === 1 ? "day" : "days"}`;
  });

  const hourMeta = $derived.by(() => {
    if (hoveredHour !== null) {
      return `${fmtHourRange(hoveredHour)} · ${fmtDuration(stats.hourly[hoveredHour])}`;
    }
    if (stats.peakHour !== null) {
      return `Peak ${fmtHourRange(stats.peakHour)} · ${fmtDuration(stats.hourly[stats.peakHour])}`;
    }
    return "No activity yet";
  });

  const busiestWeekday = $derived.by(() => {
    let best = -1;
    let bestValue = 0;
    stats.weekdayAvg.forEach((avg, index) => {
      if (avg > bestValue) {
        bestValue = avg;
        best = index;
      }
    });
    return best;
  });
  const maxWeekdayAvg = $derived(Math.max(1, ...stats.weekdayAvg));

  const selectedSessions = $derived.by(() => {
    if (!selectedApp) return [] as Session[];
    const out: Session[] = [];
    for (const day of stats.days) {
      for (const session of day.sessions) {
        if (session.app === selectedApp) out.push(session);
      }
    }
    return out;
  });
  const selectedLongest = $derived(
    selectedSessions.reduce<Session | null>(
      (best, session) => (!best || session.seconds > best.seconds ? session : best),
      null,
    ),
  );
  const selectedActiveDays = $derived.by(() => {
    if (!selectedApp) return 0;
    let count = 0;
    for (const day of stats.days) {
      if (day.apps.some((app) => app.app === selectedApp)) count += 1;
    }
    return count;
  });
  const selectedDailySeries = $derived.by(() =>
    stats.days.map((day) => ({
      key: day.key,
      seconds: day.apps.find((app) => app.app === selectedApp)?.seconds ?? 0,
    })),
  );
  const maxAppDay = $derived(Math.max(1, ...selectedDailySeries.map((item) => item.seconds)));
  const selectedPeakDay = $derived.by(() => {
    let best: { key: string; seconds: number } | null = null;
    for (const item of selectedDailySeries) {
      if (item.seconds > 0 && (!best || item.seconds > best.seconds)) best = item;
    }
    return best;
  });
  const selectedBigSessions = $derived(
    [...selectedSessions].sort((a, b) => b.seconds - a.seconds || a.start - b.start).slice(0, 4),
  );

  function choosePeriod(next: PeriodKind) {
    if (next === period) return;
    period = next;
    selectedApp = null;
    hoveredHour = null;
    hoveredPulseKey = null;
    if (inspectorEl) inspectorEl.scrollTop = 0;
  }

  function pulseMix(seconds: number): string | undefined {
    if (seconds <= 0) return undefined;
    const t = Math.pow(seconds / maxDaySeconds, 0.65);
    const pct = Math.round(8 + t * 74);
    return `color-mix(in srgb, var(--ns-text) ${pct}%, var(--ns-surface))`;
  }

  function hourBarHeight(hour: number): number {
    const seconds = stats.hourly[hour];
    if (seconds <= 0) return 0;
    return Math.max(4, (seconds / maxHourSeconds) * 86);
  }

  function selectApp(app: string) {
    selectedApp = app;
    if (inspectorEl) inspectorEl.scrollTop = 0;
  }

  function clearApp() {
    selectedApp = null;
    if (inspectorEl) inspectorEl.scrollTop = 0;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && selectedApp) clearApp();
  }
</script>

<svelte:window onkeydown={handleKeydown} />

<main class="center-pane is-scroll insights-center">
  <header class="insights-head">
    <div class="head-title">
      <div class="overline">Insights</div>
      <h1>{title}</h1>
      <p class="head-sub">{rangeLabel} · {stats.activeDays} active {stats.activeDays === 1 ? "day" : "days"} of {stats.dayCount}</p>
    </div>
    <div class="period-switch" role="group" aria-label="Insight period">
      {#each PERIODS as option (option.id)}
        <button
          class="period-option"
          class:active={period === option.id}
          aria-pressed={period === option.id}
          title={option.title}
          onclick={() => choosePeriod(option.id)}
        >
          {option.label}
        </button>
      {/each}
    </div>
  </header>

  <section class="hero-card" aria-label="Period summary">
    <div class="hero-grid">
      <div class="hero-cell hero-main">
        <span class="overline">Tracked time</span>
        <div class="hero-total tnum">{fmtDuration(stats.totalSeconds)}</div>
      </div>
      <div class="hero-cell">
        <span class="overline">Daily average</span>
        <div class="hero-value tnum">{fmtDuration(stats.dailyAvgSeconds)}</div>
        <div class="hero-sub">across {stats.dayCount} {stats.dayCount === 1 ? "day" : "days"}</div>
      </div>
      <div class="hero-cell">
        <span class="overline">Longest stretch</span>
        <div class="hero-value tnum">{stats.longest ? fmtDuration(stats.longest.seconds) : "—"}</div>
        <div class="hero-sub">
          {stats.longest
            ? `${appName(stats.longest.app)} · ${fmtWeekdayShort(stats.longest.dayKey)} ${parseDayKey(stats.longest.dayKey).d}`
            : "No sessions yet"}
        </div>
      </div>
      <div class="hero-cell">
        <span class="overline">Top app</span>
        {#if stats.apps.length > 0}
          <div class="hero-app">
            <AppIcon app={stats.apps[0].app} size={22} />
            <span class="hero-value hero-app-name">{appName(stats.apps[0].app)}</span>
          </div>
          <div class="hero-sub">{fmtDuration(stats.apps[0].seconds)} · {fmtPct(stats.apps[0].share)}</div>
        {:else}
          <div class="hero-value">—</div>
          <div class="hero-sub">No sessions yet</div>
        {/if}
      </div>
    </div>
  </section>

  <div class="insight-grid">
    <section class="insight-card hours-card" aria-label="Hours of the day">
      <div class="card-head">
        <span class="overline">Hours of the day</span>
        <span class="card-meta mono">{hourMeta}</span>
      </div>
      <div class="hours-chart">
        {#each HOURS as hour (hour)}
          {@const seconds = stats.hourly[hour]}
          {@const barTitle = `${fmtHourRange(hour)} · ${fmtDuration(seconds)}`}
          <div
            class="hour-col"
            class:peak={hour === stats.peakHour}
            class:zero={seconds <= 0}
            role="img"
            aria-label={barTitle}
            title={barTitle}
            onpointerenter={() => (hoveredHour = hour)}
            onpointerleave={() => {
              if (hoveredHour === hour) hoveredHour = null;
            }}
          >
            <span class="hour-bar" style:height={`${hourBarHeight(hour)}%`}></span>
            <span class="hour-tick mono">{HOUR_TICKS.has(hour) ? fmtHourLabel(hour).slice(0, 2) : ""}</span>
          </div>
        {/each}
      </div>
    </section>

    <section class="insight-card pulse-card" aria-label="Pulse calendar">
      <div class="card-head">
        <span class="overline">Pulse</span>
        <span class="card-meta mono">{pulseMeta}</span>
      </div>
      <div class="pulse-wrap">
        <div class="pulse-row pulse-head-row" aria-hidden="true">
          <span></span>
          {#each WEEKDAY_SHORT as label, index (index)}
            <span class="pulse-dow">{label.slice(0, 1)}</span>
          {/each}
        </div>
        {#each pulseRows as week (week.weekStartKey)}
          <div class="pulse-row">
            <span class="pulse-week mono">{fmtDateShort(week.weekStartKey)}</span>
            {#each week.cells as cell (cell.key)}
              {#if !cell.inRange}
                <span class="pulse-cell blank" aria-hidden="true"></span>
              {:else}
                {@const cellTitle = `${fmtWeekdayShort(cell.key)} ${parseDayKey(cell.key).d}: ${fmtDuration(cell.seconds)}`}
                <button
                  class="pulse-cell"
                  class:today={cell.key === todayKey}
                  style:background={pulseMix(cell.seconds)}
                  aria-label={`${cellTitle}. Open this day.`}
                  title={cellTitle}
                  onpointerenter={() => (hoveredPulseKey = cell.key)}
                  onpointerleave={() => {
                    if (hoveredPulseKey === cell.key) hoveredPulseKey = null;
                  }}
                  onclick={() => onselectday(cell.key)}
                ></button>
              {/if}
            {/each}
          </div>
        {/each}
      </div>
    </section>

    <section class="insight-card weekday-card" aria-label="Weekday averages">
      <div class="card-head">
        <span class="overline">Weekday shape</span>
        <span class="card-meta mono">Average per day</span>
      </div>
      <div class="weekday-rows">
        {#each WEEKDAY_SHORT as label, index (label)}
          {@const avg = stats.weekdayAvg[index]}
          {@const count = stats.weekdayCounts[index]}
          {@const width = avg > 0 ? Math.max(2, (avg / maxWeekdayAvg) * 100) : 0}
          <div
            class="weekday-row"
            title={`${WEEKDAY_NAMES[index]}s: ${fmtDuration(avg)} average across ${count} ${count === 1 ? "day" : "days"} with data in this window`}
          >
            <span class="weekday-name" class:busiest={index === busiestWeekday}>{label}</span>
            <span class="weekday-track" aria-hidden="true">
              <span
                class="weekday-fill"
                class:busiest={index === busiestWeekday}
                style:width={`${width}%`}
              ></span>
            </span>
            <span class="weekday-value mono tnum" class:busiest={index === busiestWeekday}>
              {avg > 0 ? fmtDuration(avg) : "—"}
            </span>
          </div>
        {/each}
      </div>
    </section>

    <section class="insight-card longest-card" aria-label="Longest stretches">
      <div class="card-head">
        <span class="overline">Longest stretches</span>
        <span class="card-meta mono">Top {Math.min(4, stats.topSessions.length)}</span>
      </div>
      {#if stats.topSessions.length === 0}
        <p class="quiet-copy">No sessions recorded in this window.</p>
      {:else}
        <div class="longest-list">
          {#each stats.topSessions.slice(0, 4) as session (session.id)}
            <button
              class="longest-row"
              title={`Open ${fmtWeekdayShort(session.dayKey)} ${parseDayKey(session.dayKey).d}`}
              aria-label={`Open ${appName(session.app)} stretch on ${fmtWeekdayShort(session.dayKey)} ${parseDayKey(session.dayKey).d}, ${fmtDuration(session.seconds)}`}
              onclick={() => onselectday(session.dayKey)}
            >
              <AppIcon app={session.app} size={24} />
              <span class="longest-main">
                <span class="longest-name">{appName(session.app)}</span>
                <span class="longest-sub mono">
                  {fmtWeekdayShort(session.dayKey)} {parseDayKey(session.dayKey).d} · {fmtTimeRange(session.start, session.end)}
                </span>
              </span>
              <span class="longest-dur mono tnum">{fmtDuration(session.seconds)}</span>
              <span class="longest-chev" aria-hidden="true"><Icon name="chevron-right" size={13} /></span>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  </div>
</main>

<aside class="inspector" bind:this={inspectorEl} aria-label="Insights context">
  {#if selectedTotal && selectedApp}
    <button class="back-btn" onclick={clearApp} title="Back to insights (Esc)">
      <Icon name="arrowleft" size={14} />
      <span>Insights</span>
      <kbd>esc</kbd>
    </button>

    <div class="detail-head">
      <AppIcon app={selectedTotal.app} size={50} />
      <div class="detail-title">
        <h2>{appName(selectedTotal.app)}</h2>
        <p>{fmtPct(selectedTotal.share)} of tracked time · {selectedSessions.length} {selectedSessions.length === 1 ? "session" : "sessions"}</p>
      </div>
    </div>

    <div class="detail-total tnum">{fmtDuration(selectedTotal.seconds)}</div>
    <div class="share-track" aria-hidden="true">
      <div
        class="share-fill"
        style:width={`${Math.max(selectedTotal.share * 100, 2)}%`}
        style:background={appColor(selectedTotal.app)}
      ></div>
    </div>

    <div class="detail-stats">
      <div class="stat">
        <span class="overline">Longest stretch</span>
        <span class="stat-value tnum">{selectedLongest ? fmtDuration(selectedLongest.seconds) : "—"}</span>
        <span class="stat-sub mono">
          {selectedLongest
            ? `${fmtWeekdayShort(selectedLongest.dayKey)} ${parseDayKey(selectedLongest.dayKey).d} · ${fmtTimeRange(selectedLongest.start, selectedLongest.end)}`
            : "—"}
        </span>
      </div>
      <div class="stat">
        <span class="overline">Average stretch</span>
        <span class="stat-value tnum">
          {fmtDuration(selectedSessions.length > 0 ? selectedTotal.seconds / selectedSessions.length : 0)}
        </span>
        <span class="stat-sub">per session</span>
      </div>
      <div class="stat">
        <span class="overline">Used on</span>
        <span class="stat-value tnum">{selectedActiveDays} of {stats.dayCount} days</span>
        <span class="stat-sub">
          {#if selectedSessions.length > 0}
            first {fmtDateShort(selectedSessions[0].dayKey)} · last {fmtDateShort(selectedSessions[selectedSessions.length - 1].dayKey)}
          {:else}
            No sessions
          {/if}
        </span>
      </div>
      <div class="stat">
        <span class="overline">Daily average</span>
        <span class="stat-value tnum">
          {fmtDuration(selectedActiveDays > 0 ? selectedTotal.seconds / selectedActiveDays : 0)}
        </span>
        <span class="stat-sub">on days used</span>
      </div>
    </div>

    <section class="app-days-section">
      <div class="section-head">
        <span class="overline">Day by day</span>
        <span class="meta">
          {selectedPeakDay ? `Peak ${fmtDateShort(selectedPeakDay.key)} · ${fmtDuration(selectedPeakDay.seconds)}` : "No sessions"}
        </span>
      </div>
      <div
        class="app-day-bars"
        role="img"
        aria-label={`${appName(selectedTotal.app)} time on each day in this period`}
      >
        {#each selectedDailySeries as item (item.key)}
          {@const height = item.seconds > 0 ? Math.max(3, (item.seconds / maxAppDay) * 100) : 0}
          <span class="app-day-slot" title={`${fmtWeekdayShort(item.key)} ${parseDayKey(item.key).d} · ${fmtDuration(item.seconds)}`}>
            {#if item.seconds > 0}
              <span
                class="app-day-fill"
                style:height={`${height}%`}
                style:background={appColor(selectedTotal.app)}
              ></span>
            {:else}
              <span class="app-day-zero"></span>
            {/if}
          </span>
        {/each}
      </div>
      <div class="app-days-labels mono" aria-hidden="true">
        <span>{fmtDateShort(stats.startKey)}</span>
        <span>{fmtDateShort(stats.endKey)}</span>
      </div>
    </section>

    <section class="big-sessions-section">
      <div class="section-head">
        <span class="overline">Biggest sessions</span>
        <span class="meta">Top {Math.min(4, selectedBigSessions.length)}</span>
      </div>
      {#if selectedBigSessions.length === 0}
        <p class="quiet-copy">No sessions recorded in this window.</p>
      {:else}
        <div class="longest-list">
          {#each selectedBigSessions as session (session.id)}
            <button
              class="longest-row"
              title={`Open ${fmtWeekdayShort(session.dayKey)} ${parseDayKey(session.dayKey).d}`}
              aria-label={`Open ${appName(session.app)} stretch on ${fmtWeekdayShort(session.dayKey)} ${parseDayKey(session.dayKey).d}, ${fmtDuration(session.seconds)}`}
              onclick={() => onselectday(session.dayKey)}
            >
              <AppIcon app={session.app} size={24} />
              <span class="longest-main">
                <span class="longest-name">{fmtWeekdayShort(session.dayKey)} {parseDayKey(session.dayKey).d}</span>
                <span class="longest-sub mono">{fmtTimeRange(session.start, session.end)}</span>
              </span>
              <span class="longest-dur mono tnum">{fmtDuration(session.seconds)}</span>
              <span class="longest-chev" aria-hidden="true"><Icon name="chevron-right" size={13} /></span>
            </button>
          {/each}
        </div>
      {/if}
    </section>
  {:else}
    <div class="inspector-body">
      {#if signals.length > 0}
        <section aria-label="Patterns">
          <div class="section-head">
            <span class="overline">Patterns</span>
            <span class="meta">from this window</span>
          </div>
          <div class="signals">
            {#each signals as signal (signal.id)}
              <div class="signal">
                <span class="signal-icon" aria-hidden="true"><Icon name={signal.icon} size={14} /></span>
                <div class="signal-copy">
                  <div class="signal-title">{signal.title}</div>
                  <p class="signal-text">{signal.body}</p>
                </div>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <section aria-label="App atlas">
        <div class="section-head">
          <span class="overline">App atlas</span>
          <span class="meta">{stats.apps.length} {stats.apps.length === 1 ? "app" : "apps"}</span>
        </div>
        {#if stats.apps.length === 0}
          <p class="quiet-copy">No apps recorded in this window. Pick another period or move through days with the calendar.</p>
        {:else}
          <div class="app-list">
            {#each stats.apps.slice(0, 8) as app (app.app)}
              <button class="app-row" onclick={() => selectApp(app.app)} title={`Inspect ${appName(app.app)}`}>
                <AppIcon app={app.app} size={24} />
                <span class="app-main">
                  <span class="app-line">
                    <span class="app-name">{appName(app.app)}</span>
                    <span class="app-time mono">{fmtDuration(app.seconds)}</span>
                  </span>
                  <span class="app-track" aria-hidden="true">
                    <span
                      class="app-fill"
                      style:width={`${Math.max(app.share * 100, 2)}%`}
                      style:background={appColor(app.app)}
                    ></span>
                  </span>
                </span>
              </button>
            {/each}
          </div>
          {#if stats.apps.length > 8}
            <p class="more-copy">+ {stats.apps.length - 8} more {stats.apps.length - 8 === 1 ? "app" : "apps"} in this period</p>
          {/if}
        {/if}
      </section>
    </div>
  {/if}
</aside>

<style>
  .insights-head {
    flex: none;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 14px;
  }

  .head-title {
    min-width: 0;
  }

  .head-title h1 {
    margin: 2px 0 0;
    font-size: 28px;
    line-height: 32px;
    font-weight: 600;
    letter-spacing: -0.65px;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .head-sub {
    margin: 4px 0 0;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .period-switch {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-top: 14px;
    padding: 2px;
    border-radius: var(--ns-radius-sm);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
  }

  .period-option {
    height: 26px;
    padding: 0 10px;
    border-radius: 7px;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .period-option:hover {
    color: var(--ns-text-secondary);
  }

  .period-option.active {
    background: var(--ns-raised);
    color: var(--ns-text);
    box-shadow: 0 0 0 1px var(--ns-line);
  }

  .hero-card {
    flex: none;
    padding: 15px 18px 16px;
    border: 1px solid var(--ns-line);
    border-radius: var(--ns-radius-md);
    background: var(--ns-surface);
  }

  .hero-grid {
    display: grid;
    grid-template-columns: 1.3fr 0.95fr 1.05fr 0.95fr;
    align-items: center;
  }

  .hero-cell {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 0 15px;
    border-left: 1px solid var(--ns-line-subtle);
  }

  .hero-main {
    padding-left: 0;
    border-left: 0;
    gap: 1px;
  }

  .hero-total {
    font-size: 39px;
    line-height: 43px;
    font-weight: 600;
    letter-spacing: -1.45px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .hero-value {
    font-size: 20px;
    line-height: 25px;
    font-weight: 600;
    letter-spacing: -0.4px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .hero-sub {
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .hero-app {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .hero-app-name {
    font-size: 17px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .insight-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    gap: 12px;
    margin-top: 12px;
    align-items: stretch;
  }

  .insight-card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 14px 16px 13px;
    border: 1px solid var(--ns-line);
    border-radius: var(--ns-radius-md);
    background: var(--ns-surface);
  }

  .card-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
    min-height: 14px;
  }

  .card-meta {
    font-size: 10px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: right;
  }

  .hours-chart {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: repeat(24, minmax(0, 1fr));
    gap: 3px;
    height: clamp(108px, 16vh, 142px);
    align-items: stretch;
  }

  .hour-col {
    height: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 4px;
  }

  .hour-bar {
    flex: none;
    width: 100%;
    border-radius: 3px 3px 1px 1px;
    background: var(--ns-line-strong);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .hour-col.peak .hour-bar {
    background: var(--ns-project-sky);
  }

  .hour-col.zero .hour-bar {
    background: var(--ns-line-subtle);
  }

  .hour-col:hover .hour-bar {
    background: var(--ns-text);
  }

  .hour-tick {
    flex: none;
    height: 12px;
    font-size: 9px;
    line-height: 12px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .pulse-wrap {
    width: 100%;
    max-width: 336px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .pulse-row {
    display: grid;
    grid-template-columns: 34px repeat(7, minmax(0, 1fr));
    gap: 4px;
    align-items: center;
  }

  .pulse-head-row {
    margin-bottom: 1px;
  }

  .pulse-dow {
    text-align: center;
    font-size: 9.5px;
    line-height: 12px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
  }

  .pulse-week {
    font-size: 9px;
    line-height: 12px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    letter-spacing: -0.3px;
  }

  .pulse-cell {
    width: 100%;
    height: 22px;
    padding: 0;
    border-radius: 5px;
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    transition: box-shadow var(--ns-dur-fast) var(--ns-ease-standard);
  }

  button.pulse-cell:hover {
    box-shadow: inset 0 0 0 1.5px var(--ns-text);
  }

  .pulse-cell.blank {
    background: transparent;
    box-shadow: none;
  }

  .pulse-cell.today,
  .pulse-cell.today:hover {
    box-shadow: inset 0 0 0 1.5px var(--ns-accent);
  }

  .weekday-rows {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 4px;
  }

  .weekday-row {
    display: grid;
    grid-template-columns: 30px minmax(0, 1fr) 46px;
    align-items: center;
    gap: 8px;
    min-height: 21px;
  }

  .weekday-name {
    font-size: 10.5px;
    line-height: 15px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
  }

  .weekday-name.busiest {
    color: var(--ns-text);
  }

  .weekday-track {
    height: 6px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .weekday-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--ns-line-strong);
  }

  .weekday-fill.busiest {
    background: var(--ns-project-sky);
  }

  .weekday-value {
    text-align: right;
    font-size: 10px;
    line-height: 14px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .weekday-value.busiest {
    color: var(--ns-text);
    font-weight: 550;
  }

  .longest-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0 -6px;
  }

  .longest-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 6px;
    border-radius: var(--ns-radius-sm);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .longest-row:hover {
    background: var(--ns-raised);
  }

  .longest-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .longest-name {
    font-size: 12.5px;
    line-height: 16px;
    font-weight: 500;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .longest-sub {
    font-size: 10px;
    line-height: 13px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .longest-dur {
    flex: none;
    font-size: 10.5px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .longest-chev {
    flex: none;
    width: 13px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ns-text-tertiary);
    opacity: 0;
    transform: translateX(-2px);
    transition:
      opacity var(--ns-dur-fast) var(--ns-ease-standard),
      transform var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .longest-row:hover .longest-chev {
    opacity: 1;
    transform: translateX(0);
  }


  .quiet-copy {
    margin: 2px 0 0;
    font-size: 12.5px;
    line-height: 18px;
    color: var(--ns-text-secondary);
  }

  .more-copy {
    margin: 9px 0 0;
    font-size: 10.5px;
    line-height: 15px;
    color: var(--ns-text-tertiary);
  }

  .back-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 26px;
    padding: 0 6px 0 2px;
    margin: 0 0 16px -2px;
    border-radius: var(--ns-radius-xs);
    color: var(--ns-text-secondary);
    font-size: 12px;
    font-weight: 500;
    transition:
      color var(--ns-dur-fast) var(--ns-ease-standard),
      background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .back-btn:hover {
    color: var(--ns-text);
    background: var(--ns-raised);
  }

  .back-btn kbd {
    margin-left: 4px;
    padding: 1px 4px;
    border: 1px solid var(--ns-line-subtle);
    border-radius: 5px;
    font-family: var(--ns-font-mono);
    font-size: 9px;
    color: var(--ns-text-tertiary);
    opacity: 0.75;
  }

  .detail-head {
    display: flex;
    align-items: center;
    gap: 13px;
    min-width: 0;
  }

  .detail-title {
    flex: 1;
    min-width: 0;
  }

  .detail-title h2 {
    margin: 1px 0 0;
    font-size: 21px;
    line-height: 26px;
    font-weight: 600;
    letter-spacing: -0.4px;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .detail-title p {
    margin: 2px 0 0;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .detail-total {
    margin-top: 18px;
    font-size: 42px;
    line-height: 46px;
    font-weight: 600;
    letter-spacing: -1.5px;
    color: var(--ns-text);
  }

  .share-track {
    height: 3px;
    margin-top: 12px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .share-fill {
    height: 100%;
    border-radius: inherit;
  }

  .detail-stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px 18px;
    margin-top: 20px;
    padding-top: 17px;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .stat-value {
    font-size: 16px;
    line-height: 21px;
    font-weight: 600;
    letter-spacing: -0.25px;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .stat-sub {
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .app-days-section,
  .big-sessions-section {
    margin-top: 21px;
    padding-top: 17px;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .app-days-section .section-head,
  .big-sessions-section .section-head {
    margin-bottom: 8px;
  }

  .app-day-bars {
    display: flex;
    align-items: stretch;
    gap: 2px;
    height: 82px;
    padding: 4px 0 2px;
  }

  .app-day-slot {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .app-day-fill {
    display: block;
    width: 100%;
    max-width: 22px;
    border-radius: 3px 3px 1px 1px;
    opacity: 0.9;
    transition: height var(--ns-dur-base) var(--ns-ease-standard);
  }

  .app-day-zero {
    display: block;
    width: 100%;
    max-width: 22px;
    height: 1px;
    margin-bottom: 1px;
    background: var(--ns-line-subtle);
  }

  .app-days-labels {
    display: flex;
    justify-content: space-between;
    margin-top: 4px;
    font-size: 9px;
    line-height: 12px;
    color: var(--ns-text-tertiary);
  }

  .inspector-body {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .signals {
    display: flex;
    flex-direction: column;
  }

  .signal {
    display: flex;
    gap: 11px;
    padding: 12px 0;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .signal:first-child {
    border-top: 0;
    padding-top: 1px;
  }

  .signal:last-child {
    padding-bottom: 0;
  }

  .signal-icon {
    width: 26px;
    height: 26px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 1px;
    border-radius: 8px;
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    color: var(--ns-text-secondary);
  }

  .signal-copy {
    min-width: 0;
  }

  .signal-title {
    font-size: 12.5px;
    line-height: 17px;
    font-weight: 550;
    color: var(--ns-text);
  }

  .signal-text {
    margin: 2px 0 0;
    font-size: 12px;
    line-height: 17px;
    color: var(--ns-text-secondary);
  }

  .app-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0 -8px;
  }

  .app-row {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 8px;
    border-radius: var(--ns-radius-sm);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .app-row:hover {
    background: color-mix(in srgb, var(--ns-surface) 82%, transparent);
  }

  .app-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .app-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }

  .app-name {
    font-size: 13px;
    line-height: 17px;
    font-weight: 500;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .app-time {
    flex: none;
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-secondary);
  }

  .app-track {
    display: block;
    height: 3px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .app-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    opacity: 0.9;
  }

  @media (max-width: 1180px) {
    .head-title h1 {
      font-size: 24px;
      line-height: 29px;
    }

    .hero-grid {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      row-gap: 14px;
    }

    .hero-cell {
      padding: 0 14px;
    }

    .hero-main {
      padding-left: 0;
    }

    .hero-cell:nth-child(3) {
      border-left: 0;
      padding-left: 0;
    }

    .hero-total {
      font-size: 34px;
      line-height: 38px;
    }

    .insight-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

