<script lang="ts">
  import Icon from "./Icon.svelte";
  import AppIcon from "./AppIcon.svelte";
  import DayDial from "./DayDial.svelte";
  import {
    getDayStats,
    hourBreakdown,
    weekComparison,
    type DayModel,
    type DayStats,
  } from "../lib/analytics";
  import { appColor, appName, OTHER_COLOR } from "../lib/apps";
  import { lanesForDay, type DialCenter } from "../lib/dial";
  import {
    addDaysKey,
    fmtDuration,
    fmtHourLabel,
    fmtHourRange,
    fmtLongDate,
    fmtNumber,
    fmtPct,
    fmtPctDelta,
    fmtWeekdayShort,
    fmtWeekRange,
    parseDayKey,
    startOfWeekKey,
  } from "../lib/format";

  interface Props {
    model: DayModel;
    weekStart: string;
    todayKey: string;
    onprevweek: () => void;
    onnextweek: () => void;
    onthisweek: () => void;
    onselectday: (key: string) => void;
  }

  let {
    model,
    weekStart,
    todayKey,
    onprevweek,
    onnextweek,
    onthisweek,
    onselectday,
  }: Props = $props();

  interface StackKey {
    id: string;
    label: string;
    color: string;
    app: string | null;
  }

  type Inspect =
    | { kind: "day"; dayKey: string }
    | { kind: "hour"; dayKey: string; hour: number }
    | null;

  const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
  const HOUR_LABELS = [0, 3, 6, 9, 12, 15, 18, 21];

  const comparison = $derived(weekComparison(model, weekStart, todayKey));
  const week = $derived(comparison.current);
  const previous = $derived(comparison.previous);
  const deltaPct = $derived(comparison.deltaPct);
  const weekEndKey = $derived(addDaysKey(weekStart, 6));
  const isThisWeek = $derived(weekStart === startOfWeekKey(todayKey));

  let inspect = $state<Inspect>(null);
  let inspectorEl = $state<HTMLElement | null>(null);

  const stackKeys = $derived.by<StackKey[]>(() => {
    const top = week.topApps.slice(0, 5);
    const list: StackKey[] = top.map((app) => ({
      id: app.app,
      label: appName(app.app),
      color: appColor(app.app),
      app: app.app,
    }));
    if (week.topApps.length > 5) {
      list.push({ id: "__other", label: "Other", color: OTHER_COLOR, app: null });
    }
    return list;
  });
  const topWeekIds = $derived(new Set(week.topApps.slice(0, 5).map((app) => app.app)));
  const maxDaySeconds = $derived(Math.max(1, ...week.days.map((day) => day.totalSeconds)));
  const maxHourSeconds = $derived(Math.max(1, ...week.hourly));

  function stackSeconds(day: DayStats, key: StackKey): number {
    if (key.app) return day.apps.find((app) => app.app === key.app)?.seconds ?? 0;
    let topSeconds = 0;
    for (const app of day.apps) {
      if (topWeekIds.has(app.app)) topSeconds += app.seconds;
    }
    return Math.max(0, day.totalSeconds - topSeconds);
  }

  function heatMix(seconds: number): string | undefined {
    if (seconds <= 0) return undefined;
    const t = Math.pow(seconds / maxHourSeconds, 0.62);
    const pct = Math.round(8 + t * 72);
    return `color-mix(in srgb, var(--ns-text) ${pct}%, var(--ns-surface))`;
  }

  function setInspectDay(key: string) {
    if (inspect?.kind !== "day" && inspectorEl) inspectorEl.scrollTop = 0;
    inspect = { kind: "day", dayKey: key };
  }

  function clearInspectDay(key: string) {
    if (inspect?.kind === "day" && inspect.dayKey === key) inspect = null;
  }

  function setInspectHour(key: string, hour: number) {
    if (inspect?.kind !== "hour" && inspectorEl) inspectorEl.scrollTop = 0;
    inspect = { kind: "hour", dayKey: key, hour };
  }

  function clearInspectHour(key: string, hour: number) {
    if (inspect?.kind === "hour" && inspect.dayKey === key && inspect.hour === hour) inspect = null;
  }

  const dayPreview = $derived.by(() => {
    if (inspect?.kind !== "day") return null;
    const day = getDayStats(model, inspect.dayKey);
    const lanes = lanesForDay(day, 3);
    const center: DialCenter = {
      eyebrow: fmtWeekdayShort(day.key),
      primary: fmtDuration(day.totalSeconds),
      secondary: `${day.apps.length} ${day.apps.length === 1 ? "app" : "apps"}`,
    };
    return { day, lanes, center };
  });

  const hourPreview = $derived.by(() => {
    if (inspect?.kind !== "hour") return null;
    const day = getDayStats(model, inspect.dayKey);
    const slices = hourBreakdown(day, inspect.hour);
    const seconds = slices.reduce((sum, slice) => sum + slice.seconds, 0);
    return { day, hour: inspect.hour, slices, seconds };
  });

  const deltaSame = $derived(deltaPct !== null && Math.abs(deltaPct) < 1);

  const weekGlance = $derived.by(() => {
    const busiest = week.busiest;
    const quietest = week.quietest;
    return [
      {
        id: "avg",
        icon: "calendar",
        label: "Daily average",
        sub: `${week.elapsedDays} of 7 days elapsed`,
        value: week.elapsedDays > 0 ? fmtDuration(week.dailyAvgSeconds) : "—",
      },
      {
        id: "busiest",
        icon: "sun",
        label: "Busiest day",
        sub: busiest ? `${fmtDuration(busiest.totalSeconds)} on screen` : "No sessions yet",
        value: busiest ? `${fmtWeekdayShort(busiest.key)} ${parseDayKey(busiest.key).d}` : "—",
      },
      {
        id: "quietest",
        icon: "moon",
        label: "Quietest active day",
        sub: quietest ? `${fmtDuration(quietest.totalSeconds)} on screen` : "No sessions yet",
        value: quietest ? `${fmtWeekdayShort(quietest.key)} ${parseDayKey(quietest.key).d}` : "—",
      },
      {
        id: "peak",
        icon: "clock",
        label: "Peak hour",
        sub:
          week.peakHour !== null
            ? `${fmtDuration(week.hourly[week.peakHour])} across the week`
            : "No sessions yet",
        value: week.peakHour !== null ? fmtHourLabel(week.peakHour) : "—",
      },
      {
        id: "switch",
        icon: "zap",
        label: "Switches",
        sub: week.totalSeconds > 0 ? `${week.switchRate.toFixed(1)} per active hour` : "No sessions yet",
        value: week.totalSeconds > 0 ? fmtNumber(week.switches) : "—",
      },
      {
        id: "night",
        icon: "moon-star",
        label: "Night hours",
        sub:
          week.totalSeconds > 0
            ? `${fmtPct(week.nightSeconds / week.totalSeconds)} of time · 23:00–06:00`
            : "No sessions yet",
        value: week.totalSeconds > 0 ? fmtDuration(week.nightSeconds) : "—",
      },
    ];
  });
</script>

<main class="center-pane is-scroll rhythm-center">
  <header class="rhythm-head">
    <div class="head-title">
      <div class="overline">Rhythm</div>
      <h1>{fmtWeekRange(weekStart, weekEndKey)}</h1>
    </div>
    <div class="head-actions">
      <div class="nav-group" role="group" aria-label="Move between weeks">
        <button class="icon-btn" onclick={onprevweek} aria-label="Previous week" title="Previous week">
          <Icon name="chevron-left" size={17} />
        </button>
        <button
          class="icon-btn"
          onclick={onnextweek}
          disabled={isThisWeek}
          aria-label="Next week"
          title={isThisWeek ? "This is the latest week" : "Next week"}
        >
          <Icon name="chevron-right" size={17} />
        </button>
      </div>
      {#if !isThisWeek}
        <button class="pill-btn" onclick={onthisweek} title="Back to this week">This week</button>
      {/if}
    </div>
  </header>

  <section class="week-hero" aria-label="Week summary">
    <div class="hero-left">
      <div class="overline">Tracked this week</div>
      <div class="hero-total tnum">{fmtDuration(week.totalSeconds)}</div>
      <div class="hero-sub">
        Daily average {fmtDuration(week.dailyAvgSeconds)} · {week.elapsedDays}
        {week.elapsedDays === 1 ? "day" : "days"} elapsed
      </div>
    </div>
    <div class="hero-delta">
      {#if deltaPct === null}
        <div class="delta-title">No prior week yet</div>
        <div class="delta-sub">This is the first week with data.</div>
      {:else if deltaSame}
        <div class="delta-title">About the same as last week</div>
        <div class="delta-sub">Last week averaged {fmtDuration(previous.dailyAvgSeconds)} a day.</div>
      {:else}
        <div class="delta-title">
          <Icon name={deltaPct < 0 ? "arrow-down-right" : "arrow-up-right"} size={16} />
          <span class="tnum">{fmtPctDelta(deltaPct)} {deltaPct < 0 ? "lighter" : "fuller"}</span>
          <span class="delta-tail">than last week</span>
        </div>
        <div class="delta-sub">Last week averaged {fmtDuration(previous.dailyAvgSeconds)} a day.</div>
      {/if}
    </div>
  </section>

  <section class="chart-card" aria-label="Day by day">
    <div class="chart-head">
      <span class="overline">Day by day</span>
      <div class="legend" aria-label="App colors">
        {#each stackKeys as key (key.id)}
          <span class="legend-item">
            <span class="legend-dot" style:background={key.color}></span>
            <span>{key.label}</span>
          </span>
        {/each}
      </div>
    </div>
    <div class="chart-cols">
      {#each week.days as day (day.key)}
        {@const height = (day.totalSeconds / maxDaySeconds) * 100}
        <button
          class="day-col"
          class:future={day.key > todayKey}
          aria-label={`Open ${fmtLongDate(day.key, true)}: ${fmtDuration(day.totalSeconds)}`}
          title={`${fmtLongDate(day.key, true)} · ${fmtDuration(day.totalSeconds)}`}
          onpointerenter={() => setInspectDay(day.key)}
          onpointerleave={() => clearInspectDay(day.key)}
          onfocus={() => setInspectDay(day.key)}
          onblur={() => clearInspectDay(day.key)}
          onclick={() => onselectday(day.key)}
        >
          <span class="bar-val mono">{day.totalSeconds > 0 ? fmtDuration(day.totalSeconds) : ""}</span>
          <span class="bar-slot">
            {#if day.totalSeconds > 0}
              <span class="bar" style:height={`${height}%`}>
                {#each stackKeys as key (key.id)}
                  {@const seconds = stackSeconds(day, key)}
                  {#if seconds > 0}
                    <span
                      class="bar-seg"
                      style:height={`${(seconds / day.totalSeconds) * 100}%`}
                      style:background={key.color}
                    ></span>
                  {/if}
                {/each}
              </span>
            {:else}
              <span class="bar-zero" aria-hidden="true"></span>
            {/if}
          </span>
          <span class="bar-day" class:today={day.key === todayKey} class:future={day.key > todayKey}>
            {fmtWeekdayShort(day.key)}
            <span class="bar-date">{parseDayKey(day.key).d}</span>
          </span>
        </button>
      {/each}
    </div>
  </section>

  <section class="chart-card heat-card" aria-label="Hours of the week">
    <div class="chart-head">
      <span class="overline">When the week happened</span>
      <span class="heat-peak mono">
        {week.peakHour !== null ? `Peak ${fmtHourRange(week.peakHour)}` : "No activity yet"}
      </span>
    </div>

    <div class="heat-hours" aria-hidden="true">
      <span></span>
      {#each HOUR_LABELS as hour (hour)}
        <span class="heat-hour mono">{String(hour).padStart(2, "0")}</span>
      {/each}
    </div>

    <div class="heat-rows">
      {#each week.days as day (day.key)}
        <div class="heat-row">
          <span class="heat-day" class:today={day.key === todayKey}>{fmtWeekdayShort(day.key)}</span>
          {#each HOURS as hour (hour)}
            {@const seconds = day.hourly[hour]}
            {@const cellTitle = `${fmtWeekdayShort(day.key)} ${parseDayKey(day.key).d} · ${fmtHourRange(hour)} · ${fmtDuration(seconds)}`}
            <button
              class="heat-cell"
              style:background={heatMix(seconds)}
              aria-label={`${cellTitle}. Open this day.`}
              title={cellTitle}
              onpointerenter={() => setInspectHour(day.key, hour)}
              onpointerleave={() => clearInspectHour(day.key, hour)}
              onfocus={() => setInspectHour(day.key, hour)}
              onblur={() => clearInspectHour(day.key, hour)}
              onclick={() => onselectday(day.key)}
            ></button>
          {/each}
        </div>
      {/each}
    </div>

    <div class="heat-foot">
      <span class="heat-hint">Hover an hour to preview · Click to open the day</span>
      <span class="heat-legend" aria-hidden="true">
        <span>Less</span>
        {#each [10, 28, 48, 68, 82] as pct (pct)}
          <span
            class="heat-swatch"
            style:background={`color-mix(in srgb, var(--ns-text) ${pct}%, var(--ns-surface))`}
          ></span>
        {/each}
        <span>More</span>
      </span>
    </div>
  </section>
</main>

<aside class="inspector" bind:this={inspectorEl} aria-label="Week context">
  {#if hourPreview}
    <div class="preview">
      <div class="preview-top">
        <span class="overline">Hour preview</span>
        <span class="preview-hint">Click grid to open day</span>
      </div>
      <div class="preview-label">{fmtLongDate(hourPreview.day.key, true)}</div>
      <div class="preview-time tnum">{fmtHourRange(hourPreview.hour)}</div>
      <div class="preview-total tnum">{fmtDuration(hourPreview.seconds)}</div>
      <p class="preview-sub">
        {#if hourPreview.seconds > 0}
          {fmtPct(hourPreview.seconds / Math.max(1, hourPreview.day.totalSeconds))} of the day’s screen time · {fmtDuration(hourPreview.day.totalSeconds)} total
        {:else}
          No screen time in this hour.
        {/if}
      </p>
      {#if hourPreview.slices.length > 0}
        <div class="section-head preview-head">
          <span class="overline">In this hour</span>
          <span class="meta">{hourPreview.slices.length} {hourPreview.slices.length === 1 ? "app" : "apps"}</span>
        </div>
        <div class="preview-list">
          {#each hourPreview.slices as slice (slice.app)}
            <div class="p-app-row">
              <AppIcon app={slice.app} size={22} />
              <div class="p-app-main">
                <div class="p-app-line">
                  <span class="p-app-name">{appName(slice.app)}</span>
                  <span class="p-app-time mono">{fmtDuration(slice.seconds)}</span>
                </div>
                <span class="p-app-track" aria-hidden="true">
                  <span
                    class="p-app-fill"
                    style:width={`${Math.max(slice.share * 100, 2)}%`}
                    style:background={appColor(slice.app)}
                  ></span>
                </span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {:else if dayPreview}
    <div class="preview">
      <div class="preview-top">
        <span class="overline">Day preview</span>
        <span class="preview-hint">Click bar to open</span>
      </div>
      <div class="preview-title">{fmtLongDate(dayPreview.day.key, true)}</div>
      <div class="preview-dial">
        <DayDial
          day={dayPreview.day}
          lanes={dayPreview.lanes}
          center={dayPreview.center}
          interactive={false}
        />
      </div>
      <div class="preview-facts">
        <div class="p-fact">
          <span class="overline">Deepest stretch</span>
          <span class="p-fact-value tnum">
            {dayPreview.day.longest ? fmtDuration(dayPreview.day.longest.seconds) : "—"}
          </span>
          <span class="p-fact-sub">
            {dayPreview.day.longest ? appName(dayPreview.day.longest.app) : "No sessions"}
          </span>
        </div>
        <div class="p-fact">
          <span class="overline">Switches</span>
          <span class="p-fact-value tnum">
            {dayPreview.day.totalSeconds > 0 ? fmtNumber(dayPreview.day.switches) : "—"}
          </span>
          <span class="p-fact-sub">
            {dayPreview.day.totalSeconds > 0
              ? `${dayPreview.day.switchRate.toFixed(1)} per active hour`
              : "No sessions"}
          </span>
        </div>
      </div>
      <div class="section-head preview-head">
        <span class="overline">Top apps</span>
        <span class="meta">
          {dayPreview.day.apps.length} {dayPreview.day.apps.length === 1 ? "app" : "apps"}
        </span>
      </div>
      {#if dayPreview.day.apps.length === 0}
        <p class="quiet-copy">No sessions recorded on this day.</p>
      {:else}
        <div class="preview-list">
          {#each dayPreview.day.apps.slice(0, 5) as app, index (app.app)}
            <div class="p-app-row">
              <AppIcon app={app.app} size={22} />
              <div class="p-app-main">
                <div class="p-app-line">
                  <span class="p-app-name">{appName(app.app)}</span>
                  <span class="p-app-time mono">{fmtDuration(app.seconds)}</span>
                </div>
                <span class="p-app-track" aria-hidden="true">
                  <span
                    class="p-app-fill"
                    style:width={`${Math.max(app.share * 100, 2)}%`}
                    style:background={index < 3 ? appColor(app.app) : OTHER_COLOR}
                  ></span>
                </span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="week-overview">
      <section class="ov-section">
        <div class="section-head">
          <span class="overline">Week at a glance</span>
          <span class="meta">{week.activeDays} active {week.activeDays === 1 ? "day" : "days"}</span>
        </div>
        <div class="glance">
          {#each weekGlance as item (item.id)}
            <div class="glance-row">
              <span class="glance-icon" aria-hidden="true"><Icon name={item.icon} size={14} /></span>
              <div class="glance-copy">
                <div class="glance-label">{item.label}</div>
                <div class="glance-sub">{item.sub}</div>
              </div>
              <div class="glance-value tnum">{item.value}</div>
            </div>
          {/each}
        </div>
      </section>

      <section class="ov-section">
        <div class="section-head">
          <span class="overline">Top apps this week</span>
          <span class="meta">{week.topApps.length} {week.topApps.length === 1 ? "app" : "apps"}</span>
        </div>
        {#if week.topApps.length === 0}
          <p class="quiet-copy">
            No sessions recorded this week. Pick another week or open a day from the calendar.
          </p>
        {:else}
          <div class="preview-list">
            {#each week.topApps.slice(0, 6) as app, index (app.app)}
              <div class="p-app-row">
                <AppIcon app={app.app} size={22} />
                <div class="p-app-main">
                  <div class="p-app-line">
                    <span class="p-app-name">{appName(app.app)}</span>
                    <span class="p-app-time mono">{fmtDuration(app.seconds)}</span>
                  </div>
                  <span class="p-app-track" aria-hidden="true">
                    <span
                      class="p-app-fill"
                      style:width={`${Math.max(app.share * 100, 2)}%`}
                      style:background={index < 5 ? appColor(app.app) : OTHER_COLOR}
                    ></span>
                  </span>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    </div>
  {/if}
</aside>

<style>
  .rhythm-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 12px;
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
    white-space: nowrap;
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  .nav-group {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    padding: 1px;
    border-radius: var(--ns-radius-sm);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
  }

  .nav-group .icon-btn {
    width: 27px;
    height: 27px;
    border-radius: 7px;
  }

  .pill-btn {
    height: 30px;
    padding: 0 11px;
    border-radius: var(--ns-radius-sm);
    font-size: 12px;
    font-weight: 500;
    color: var(--ns-text-secondary);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .pill-btn:hover {
    background: var(--ns-raised);
    color: var(--ns-text);
  }

  .week-hero {
    flex: none;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
    margin-bottom: 13px;
    padding: 0 2px;
  }

  .hero-left {
    min-width: 0;
  }

  .hero-total {
    margin-top: 2px;
    font-size: 43px;
    line-height: 47px;
    font-weight: 600;
    letter-spacing: -1.6px;
    color: var(--ns-text);
  }

  .hero-sub {
    margin-top: 2px;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
  }

  .hero-delta {
    padding-bottom: 3px;
    text-align: right;
    min-width: 0;
  }

  .delta-title {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 5px;
    flex-wrap: wrap;
    font-size: 14px;
    line-height: 19px;
    font-weight: 550;
    letter-spacing: -0.1px;
    color: var(--ns-text);
  }

  .delta-tail {
    font-weight: 450;
    color: var(--ns-text-secondary);
  }

  .delta-sub {
    margin-top: 3px;
    font-size: 11px;
    line-height: 15px;
    color: var(--ns-text-tertiary);
  }

  .chart-card {
    flex: none;
    padding: 14px 16px 10px;
    border: 1px solid var(--ns-line);
    border-radius: var(--ns-radius-md);
    background: var(--ns-surface);
  }

  .chart-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    flex-wrap: wrap;
    margin-bottom: 10px;
    min-height: 18px;
  }

  .legend {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 3px 11px;
  }

  .legend-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 10.5px;
    line-height: 15px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .legend-dot {
    width: 6px;
    height: 6px;
    flex: none;
    border-radius: var(--ns-radius-full);
  }

  .chart-cols {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 2px;
  }

  .day-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    padding: 4px 4px 5px;
    border-radius: var(--ns-radius-sm);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .day-col:hover {
    background: color-mix(in srgb, var(--ns-raised) 78%, transparent);
  }

  .bar-val {
    height: 16px;
    margin-bottom: 4px;
    font-size: 9.5px;
    line-height: 16px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .bar-slot {
    width: 100%;
    height: clamp(92px, 15vh, 146px);
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .bar {
    width: clamp(22px, 58%, 42px);
    min-height: 3px;
    display: flex;
    flex-direction: column-reverse;
    border-radius: 6px 6px 3px 3px;
    overflow: hidden;
  }

  .bar-seg {
    display: block;
    width: 100%;
    min-height: 2px;
    flex: none;
  }

  .bar-zero {
    width: clamp(22px, 58%, 42px);
    height: 2px;
    margin-bottom: 1px;
    border-radius: 2px;
    background: var(--ns-line);
  }

  .bar-day {
    margin-top: 6px;
    font-size: 10.5px;
    line-height: 15px;
    font-weight: 500;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .bar-date {
    margin-left: 2px;
    font-family: var(--ns-font-mono);
    font-size: 9.5px;
    font-weight: 450;
    color: var(--ns-text-tertiary);
  }

  .bar-day.today,
  .bar-day.today .bar-date {
    color: var(--ns-accent-ink);
  }

  .bar-day.future,
  .bar-day.future .bar-date,
  .day-col.future:hover .bar-day.future,
  .day-col.future:hover .bar-day.future .bar-date {
    color: var(--ns-text-disabled);
  }

  .heat-card {
    margin-top: 12px;
    padding-bottom: 11px;
  }

  .heat-peak {
    font-size: 10px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .heat-hours,
  .heat-row {
    display: grid;
    grid-template-columns: 28px repeat(24, minmax(0, 1fr));
    gap: 4px;
  }

  .heat-hours {
    margin-bottom: 4px;
  }

  .heat-hour {
    grid-column: span 3;
    font-size: 9px;
    line-height: 12px;
    color: var(--ns-text-tertiary);
  }

  .heat-rows {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .heat-row {
    align-items: center;
  }

  .heat-day {
    font-size: 10px;
    line-height: 14px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .heat-day.today {
    color: var(--ns-accent-ink);
    font-weight: 650;
  }

  .heat-cell {
    height: clamp(15px, 2.1vh, 22px);
    padding: 0;
    border-radius: 4px;
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    transition: box-shadow var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .heat-cell:hover {
    box-shadow: inset 0 0 0 1.5px var(--ns-text);
  }

  .heat-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 10px;
    flex-wrap: wrap;
    margin-top: 9px;
    padding-top: 8px;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .heat-hint {
    font-size: 10px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
  }

  .heat-legend {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 9.5px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .heat-swatch {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
  }

  .preview-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }

  .preview-hint {
    font-size: 10px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .preview-label {
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
  }

  .preview-title {
    margin-top: 12px;
    font-size: 20px;
    line-height: 26px;
    font-weight: 600;
    letter-spacing: -0.35px;
    color: var(--ns-text);
  }

  .preview-time {
    margin-top: 3px;
    font-size: 27px;
    line-height: 33px;
    font-weight: 600;
    letter-spacing: -0.7px;
    color: var(--ns-text);
  }

  .preview-total {
    margin-top: 7px;
    font-size: 40px;
    line-height: 44px;
    font-weight: 600;
    letter-spacing: -1.4px;
    color: var(--ns-text);
  }

  .preview-sub {
    margin: 4px 0 0;
    font-size: 11.5px;
    line-height: 17px;
    color: var(--ns-text-secondary);
  }

  .preview-dial {
    width: 252px;
    height: 252px;
    margin: 10px auto 6px;
  }

  .preview-facts {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
    margin: 6px 0 16px;
    padding: 11px 0;
    border-top: 1px solid var(--ns-line-subtle);
    border-bottom: 1px solid var(--ns-line-subtle);
  }

  .p-fact {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .p-fact-value {
    font-size: 16px;
    line-height: 21px;
    font-weight: 600;
    letter-spacing: -0.25px;
    color: var(--ns-text);
  }

  .p-fact-sub {
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .preview-head {
    margin-top: 18px;
  }

  .preview-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 -6px;
  }

  .p-app-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px;
    border-radius: var(--ns-radius-xs);
  }

  .p-app-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .p-app-line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }

  .p-app-name {
    font-size: 12.5px;
    line-height: 16px;
    font-weight: 500;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .p-app-time {
    flex: none;
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-secondary);
  }

  .p-app-track {
    height: 3px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .p-app-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    opacity: 0.9;
  }

  .quiet-copy {
    margin: 2px 0 0;
    font-size: 12.5px;
    line-height: 18px;
    color: var(--ns-text-secondary);
  }

  .week-overview {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .glance {
    display: flex;
    flex-direction: column;
  }

  .glance-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 0;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .glance-row:first-child {
    border-top: 0;
    padding-top: 1px;
  }

  .glance-icon {
    width: 26px;
    height: 26px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    color: var(--ns-text-secondary);
  }

  .glance-copy {
    flex: 1;
    min-width: 0;
  }

  .glance-label {
    font-size: 12.5px;
    line-height: 17px;
    font-weight: 550;
    color: var(--ns-text);
  }

  .glance-sub {
    font-size: 11px;
    line-height: 15px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .glance-value {
    flex: none;
    margin-left: 8px;
    font-size: 13.5px;
    line-height: 18px;
    font-weight: 600;
    letter-spacing: -0.15px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  @media (max-width: 1220px) {
    .head-title h1 {
      font-size: 23px;
      line-height: 28px;
    }
    .hero-total {
      font-size: 38px;
      line-height: 42px;
    }
  }
</style>
