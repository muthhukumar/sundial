<script lang="ts">
  import Icon from "./Icon.svelte";
  import Mark from "./Mark.svelte";
  import { getDayStats, type DayModel } from "../lib/analytics";
  import {
    fmtDuration,
    fmtLongDate,
    fmtMonthYear,
    fmtTime,
    MONDAY_LABELS,
    monthGrid,
    parseDayKey,
  } from "../lib/format";
  import type { AppView, Theme } from "../lib/types";

  interface Props {
    model: DayModel;
    todayKey: string;
    selectedKey: string;
    view: AppView;
    theme: Theme;
    refreshing: boolean;
    lastUpdated: number;
    refreshFailed: boolean;
    onselectdate: (key: string) => void;
    onview: (view: AppView) => void;
    ontoggletheme: (theme: Theme) => void;
    onrefresh: () => void;
  }

  let {
    model,
    todayKey,
    selectedKey,
    view,
    theme,
    refreshing,
    lastUpdated,
    refreshFailed,
    onselectdate,
    onview,
    ontoggletheme,
    onrefresh,
  }: Props = $props();

  const todayParts = $derived(parseDayKey(todayKey));
  const initialNow = new Date();
  let viewYear = $state(initialNow.getFullYear());
  let viewMonth = $state(initialNow.getMonth());

  // Follow the selected day whenever it changes from the calendar, arrows or another view.
  $effect(() => {
    const key = selectedKey;
    const parts = parseDayKey(key);
    viewYear = parts.y;
    viewMonth = parts.m - 1;
  });

  const cells = $derived.by(() =>
    monthGrid(viewYear, viewMonth).map((cell) => {
      const seconds = cell.inMonth ? getDayStats(model, cell.key).totalSeconds : 0;
      return { ...cell, seconds };
    }),
  );
  const maxMonthSeconds = $derived(Math.max(1, ...cells.map((cell) => cell.seconds)));
  const canGoNext = $derived(
    viewYear < todayParts.y || (viewYear === todayParts.y && viewMonth < todayParts.m - 1),
  );

  function shiftMonth(delta: number) {
    const total = viewYear * 12 + viewMonth + delta;
    viewYear = Math.floor(total / 12);
    viewMonth = ((total % 12) + 12) % 12;
  }

  function jumpToSelectedMonth() {
    const parts = parseDayKey(selectedKey);
    viewYear = parts.y;
    viewMonth = parts.m - 1;
  }

  function dateTitle(key: string, seconds: number): string {
    const day = fmtLongDate(key, true);
    return seconds > 28 ? `${day} · ${fmtDuration(seconds)}` : day;
  }
</script>

<aside class="sidebar">
  <div class="brand-row" data-tauri-drag-region>
    <Mark size={24} />
    <span class="brand-name">Sundial</span>
  </div>
  <p class="tagline">Screen Time, in focus.</p>

  <nav class="nav" aria-label="Views">
    <button
      class="nav-item"
      class:active={view === "day"}
      aria-current={view === "day" ? "page" : undefined}
      onclick={() => onview("day")}
      title="Today — 1"
    >
      <Icon name="sun" size={18} />
      <span class="nav-label">Today</span>
      {#if view === "day" && selectedKey === todayKey}
        <span class="now-dot" aria-hidden="true"></span>
      {/if}
      <kbd>1</kbd>
    </button>
    <button
      class="nav-item"
      class:active={view === "rhythm"}
      aria-current={view === "rhythm" ? "page" : undefined}
      onclick={() => onview("rhythm")}
      title="Rhythm — 2"
    >
      <Icon name="activity" size={18} />
      <span class="nav-label">Rhythm</span>
      <kbd>2</kbd>
    </button>
    <button
      class="nav-item"
      class:active={view === "insights"}
      aria-current={view === "insights" ? "page" : undefined}
      onclick={() => onview("insights")}
      title="Insights — 3"
    >
      <Icon name="sparkles" size={18} />
      <span class="nav-label">Insights</span>
      <kbd>3</kbd>
    </button>
  </nav>

  <div class="hairline" role="presentation"></div>

  <section class="calendar" aria-label="Calendar">
    <header class="cal-head">
      <button class="icon-btn cal-arrow" onclick={() => shiftMonth(-1)} aria-label="Previous month" title="Previous month">
        <Icon name="chevron-left" size={15} />
      </button>
      <button class="month-label overline" onclick={jumpToSelectedMonth} title="Jump to selected day">
        {fmtMonthYear(viewYear, viewMonth)}
      </button>
      <button
        class="icon-btn cal-arrow"
        onclick={() => shiftMonth(1)}
        disabled={!canGoNext}
        aria-label="Next month"
        title="Next month"
      >
        <Icon name="chevron-right" size={15} />
      </button>
    </header>

    <div class="weekdays" aria-hidden="true">
      {#each MONDAY_LABELS as label, index (index)}
        <span>{label}</span>
      {/each}
    </div>

    <div class="days">
      {#each cells as cell (cell.key)}
        {#if !cell.inMonth}
          <span class="day outside" aria-hidden="true"></span>
        {:else}
          {@const future = cell.key > todayKey}
          {@const isToday = cell.key === todayKey}
          <button
            class="day"
            class:selected={cell.key === selectedKey}
            class:today={isToday}
            disabled={future}
            aria-label={dateTitle(cell.key, cell.seconds)}
            aria-current={isToday ? "date" : undefined}
            title={dateTitle(cell.key, cell.seconds)}
            onclick={() => onselectdate(cell.key)}
          >
            <span class="day-num">{cell.day}</span>
            {#if cell.seconds > 0}
              <span
                class="day-dot"
                style:opacity={0.38 + 0.62 * Math.sqrt(cell.seconds / maxMonthSeconds)}
              ></span>
            {/if}
          </button>
        {/if}
      {/each}
    </div>
  </section>

  <div class="spacer"></div>

  <div class="hints" aria-hidden="true">
    <span><kbd>←</kbd><kbd>→</kbd> Days</span>
    <span><kbd>F</kbd> Focus</span>
  </div>

  <div class="theme-switch" role="group" aria-label="Theme">
    <button
      class="theme-option"
      class:active={theme === "night"}
      aria-pressed={theme === "night"}
      onclick={() => ontoggletheme("night")}
      title="Night"
    >
      <Icon name="moon" size={13} />
      <span>Night</span>
    </button>
    <button
      class="theme-option"
      class:active={theme === "daylight"}
      aria-pressed={theme === "daylight"}
      onclick={() => ontoggletheme("daylight")}
      title="Daylight"
    >
      <Icon name="sun" size={13} />
      <span>Daylight</span>
    </button>
  </div>

  <footer class="status">
    <div class="status-row">
      <span class="status-dot" class:warn={refreshFailed} aria-hidden="true"></span>
      <span class="status-text">{refreshFailed ? "Couldn’t refresh" : "Screen Time connected"}</span>
    </div>
    <div class="updated-row">
      <span class="mono updated-text">{refreshFailed ? "Showing earlier data" : `Updated ${fmtTime(lastUpdated)}`}</span>
      <button
        class="icon-btn refresh-btn"
        class:spinning={refreshing}
        onclick={onrefresh}
        disabled={refreshing}
        aria-label="Refresh Screen Time"
        title="Refresh Screen Time (R)"
      >
        <Icon name="refresh" size={13} />
      </button>
    </div>
  </footer>
</aside>

<style>
  .sidebar {
    width: var(--sidebar-w);
    flex: none;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0 14px 12px;
    background: var(--ns-canvas);
    border-right: 1px solid var(--ns-line-subtle);
    overflow: hidden;
    user-select: none;
  }

  .brand-row {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 50px 6px 0;
    flex: none;
  }

  .brand-name {
    font-size: 17px;
    line-height: 24px;
    font-weight: 600;
    letter-spacing: -0.35px;
    color: var(--ns-text);
  }

  .tagline {
    margin: 3px 0 0;
    padding-left: 39px;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-tertiary);
    flex: none;
  }

  .nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 20px;
    flex: none;
  }

  .nav-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 34px;
    padding: 0 8px;
    border-radius: var(--ns-radius-sm);
    color: var(--ns-text-secondary);
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .nav-item :global(svg) {
    color: var(--ns-text-tertiary);
    transition: color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .nav-item:hover {
    background: color-mix(in srgb, var(--ns-surface) 70%, transparent);
    color: var(--ns-text);
  }

  .nav-item.active {
    background: var(--ns-surface);
    color: var(--ns-text);
    box-shadow: inset 0 0 0 1px var(--ns-line);
  }

  .nav-item.active :global(svg) {
    color: var(--ns-text);
  }

  .nav-label {
    font-size: 13.5px;
    font-weight: 500;
    letter-spacing: -0.05px;
    flex: 1;
  }

  .now-dot {
    width: 5px;
    height: 5px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-accent);
    margin-right: 2px;
    flex: none;
  }

  kbd {
    font-family: var(--ns-font-mono);
    font-size: 9.5px;
    line-height: 12px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
    border: 1px solid var(--ns-line-subtle);
    border-radius: 5px;
    padding: 1px 4px;
    min-width: 17px;
    text-align: center;
    background: color-mix(in srgb, var(--ns-surface) 55%, transparent);
  }

  .nav-item kbd {
    opacity: 0.72;
  }

  .nav-item:hover kbd,
  .nav-item.active kbd {
    opacity: 1;
    color: var(--ns-text-secondary);
  }

  .hairline {
    height: 1px;
    background: var(--ns-line-subtle);
    margin: 16px 4px 12px;
    flex: none;
  }

  .calendar {
    flex: none;
    padding: 0 2px;
  }

  .cal-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    margin-bottom: 8px;
  }

  .cal-arrow {
    width: 24px;
    height: 24px;
    border-radius: var(--ns-radius-xs);
  }

  .month-label {
    flex: 1;
    height: 26px;
    text-align: center;
    color: var(--ns-text-secondary);
    border-radius: var(--ns-radius-xs);
    transition: color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .month-label:hover {
    color: var(--ns-text);
  }

  .weekdays {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    margin-bottom: 3px;
  }

  .weekdays span {
    height: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
  }

  .days {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    row-gap: 2px;
  }

  .day {
    position: relative;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ns-radius-xs);
    color: var(--ns-text-secondary);
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .day-num {
    font-family: var(--ns-font-mono);
    font-size: 11px;
    line-height: 14px;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.2px;
  }

  .day:hover:not(:disabled) {
    background: var(--ns-raised);
    color: var(--ns-text);
  }

  .day.selected {
    background: var(--ns-raised);
    color: var(--ns-text);
    box-shadow: inset 0 0 0 1px var(--ns-line);
  }

  .day.today {
    color: var(--ns-accent-ink);
    font-weight: 600;
  }

  .day.today .day-num {
    font-weight: 650;
  }

  .day:disabled {
    color: var(--ns-text-disabled);
  }

  .day.outside {
    pointer-events: none;
  }

  .day-dot {
    position: absolute;
    left: 50%;
    bottom: 2px;
    width: 3px;
    height: 3px;
    margin-left: -1.5px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-text-secondary);
  }

  .day.today .day-dot {
    background: var(--ns-accent);
    opacity: 1 !important;
  }

  .day.selected:not(.today) .day-dot {
    background: var(--ns-text);
  }

  .spacer {
    flex: 1 1 auto;
    min-height: 10px;
  }

  .hints {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 5px;
    margin-bottom: 10px;
    font-size: 10.5px;
    color: var(--ns-text-tertiary);
    flex: none;
  }

  .hints span {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    white-space: nowrap;
  }

  .hints kbd {
    padding: 1px 3px;
    min-width: 16px;
    font-size: 9px;
    background: transparent;
  }

  .theme-switch {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ns-radius-sm);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    flex: none;
  }

  .theme-option {
    flex: 1;
    height: 27px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    border-radius: 7px;
    font-size: 11.5px;
    font-weight: 500;
    color: var(--ns-text-tertiary);
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .theme-option:hover {
    color: var(--ns-text-secondary);
  }

  .theme-option.active {
    background: var(--ns-raised);
    color: var(--ns-text);
    box-shadow: 0 0 0 1px var(--ns-line);
  }

  .status {
    flex: none;
    margin-top: 12px;
    padding: 0 5px;
  }

  .status-row {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .status-dot {
    width: 5px;
    height: 5px;
    flex: none;
    border-radius: var(--ns-radius-full);
    background: var(--ns-project-sage);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ns-project-sage) 22%, transparent);
  }

  .status-dot.warn {
    background: var(--ns-danger);
    box-shadow: none;
  }

  .status-text {
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .updated-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    margin-top: 1px;
    padding-left: 12px;
  }

  .updated-text {
    font-size: 10px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .refresh-btn {
    width: 22px;
    height: 22px;
    border-radius: var(--ns-radius-xs);
  }

  .refresh-btn.spinning :global(svg) {
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-height: 740px) {
    .brand-row {
      padding-top: 44px;
    }
    .tagline {
      display: none;
    }
    .nav {
      margin-top: 14px;
    }
    .hairline {
      margin: 10px 4px 8px;
    }
    .day {
      height: 25px;
    }
    .hints {
      display: none;
    }
  }
</style>
