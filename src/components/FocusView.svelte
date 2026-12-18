<script lang="ts">
  import Icon from "./Icon.svelte";
  import Mark from "./Mark.svelte";
  import AppIcon from "./AppIcon.svelte";
  import DayDial from "./DayDial.svelte";
  import type { DayStats, Session } from "../lib/analytics";
  import { appColor, appName, OTHER_COLOR } from "../lib/apps";
  import { lanesForDay, type DialCenter } from "../lib/dial";
  import {
    fmtDateUpper,
    fmtDuration,
    fmtNumber,
    fmtOverlineDate,
    fmtTime,
    fmtTimeRange,
    fmtWeekday,
  } from "../lib/format";

  interface Props {
    day: DayStats;
    todayKey: string;
    clockMs: number;
    onclose: () => void;
  }

  let { day, todayKey, clockMs, onclose }: Props = $props();

  let hoveredSession = $state<Session | null>(null);
  let pinnedId = $state<string | null>(null);

  const isToday = $derived(day.key === todayKey);
  const overline = $derived(isToday ? fmtOverlineDate(day.key) : fmtDateUpper(day.key));
  const title = $derived(isToday ? "Today" : fmtWeekday(day.key));
  const lanes = $derived(lanesForDay(day, 5));
  const pinnedSession = $derived(pinnedId ? (day.sessions.find((session) => session.id === pinnedId) ?? null) : null);
  const activeSession = $derived(hoveredSession ?? pinnedSession);
  const focusApp = $derived(activeSession?.app ?? null);
  const highlightSessionId = $derived(activeSession?.id ?? null);
  const clock = $derived(fmtTime(clockMs));

  function sessionCenter(session: Session): DialCenter {
    return {
      eyebrow: appName(session.app),
      primary: fmtDuration(session.seconds),
      secondary: fmtTimeRange(session.start, session.end),
      color: appColor(session.app),
    };
  }

  const center = $derived.by<DialCenter>(() => {
    if (activeSession) return sessionCenter(activeSession);
    if (isToday) {
      return {
        eyebrow: "Local time",
        primary: clock,
        secondary: day.totalSeconds > 0 ? `${fmtDuration(day.totalSeconds)} on screen so far` : "Nothing recorded yet",
      };
    }
    return {
      eyebrow: "Time on screen",
      primary: fmtDuration(day.totalSeconds),
      secondary:
        day.sessions.length > 0
          ? `${day.apps.length} ${day.apps.length === 1 ? "app" : "apps"} · ${day.sessions.length} ${day.sessions.length === 1 ? "session" : "sessions"}`
          : "No sessions recorded",
    };
  });

  const facts = $derived.by(() => {
    const longest = day.longest;
    return [
      {
        label: "Deepest stretch",
        value: longest ? fmtDuration(longest.seconds) : "—",
        sub: longest
          ? `${appName(longest.app)} · ${fmtTimeRange(longest.start, longest.end)}`
          : "No sessions",
      },
      {
        label: "Switches",
        value: day.totalSeconds > 0 ? fmtNumber(day.switches) : "—",
        sub: day.totalSeconds > 0 ? `${day.switchRate.toFixed(1)} per active hour` : "No sessions",
      },
      {
        label: "First light",
        value: day.firstStart !== null ? fmtTime(day.firstStart) : "—",
        sub: day.firstStart !== null ? "first app opened" : "A quiet start",
      },
      {
        label: "Last active",
        value: day.lastEnd !== null ? fmtTime(day.lastEnd) : "—",
        sub: day.lastEnd !== null ? "most recent session" : "Nothing recorded",
      },
    ];
  });

  const topSeconds = $derived(Math.max(1, day.apps[0]?.seconds ?? 1));

  function togglePin(session: Session) {
    pinnedId = pinnedId === session.id ? null : session.id;
  }
</script>

<div class="focus-overlay" role="dialog" aria-modal="true" aria-label="Focus view">
  <header class="focus-top">
    <div class="focus-brand">
      <Mark size={20} />
      <span class="overline">Focus view</span>
    </div>
    <button class="exit-btn" onclick={onclose} title="Exit focus view (Esc)">
      <Icon name="minimize" size={14} />
      <span>Exit focus</span>
      <kbd>esc</kbd>
    </button>
  </header>

  <div class="focus-body">
    <div class="focus-left">
      <div class="focus-dial">
        <DayDial
          {day}
          {lanes}
          {center}
          {highlightSessionId}
          {focusApp}
          nowMs={isToday ? clockMs : null}
          onhoversession={(session) => (hoveredSession = session)}
          onselectsession={togglePin}
        />
      </div>
    </div>

    <div class="focus-right">
      <div class="overline">{overline}</div>
      <h1>{title}</h1>
      <div class="focus-total tnum">{fmtDuration(day.totalSeconds)}</div>
      <div class="focus-total-sub">
        across {day.apps.length} {day.apps.length === 1 ? "app" : "apps"} · {day.sessions.length} {day.sessions.length === 1 ? "session" : "sessions"}
      </div>

      <div class="focus-facts">
        {#each facts as fact (fact.label)}
          <div class="focus-fact">
            <span class="overline">{fact.label}</span>
            <span class="focus-fact-value tnum">{fact.value}</span>
            <span class="focus-fact-sub">{fact.sub}</span>
          </div>
        {/each}
      </div>

      <section class="focus-apps" aria-label="Top apps">
        <div class="section-head">
          <span class="overline">Where it went</span>
          <span class="meta">Hover an arc · Click to pin</span>
        </div>
        {#if day.apps.length === 0}
          <p class="focus-quiet">Nothing on screen yet.</p>
        {:else}
          <div class="focus-app-list">
            {#each day.apps.slice(0, 4) as app, index (app.app)}
              <div class="focus-app-row" class:active={activeSession?.app === app.app}>
                <AppIcon app={app.app} size={22} />
                <span class="focus-app-name">{appName(app.app)}</span>
                <span class="focus-app-track" aria-hidden="true">
                  <span
                    class="focus-app-fill"
                    style:width={`${Math.max((app.seconds / topSeconds) * 100, 2)}%`}
                    style:background={index < 5 ? appColor(app.app) : OTHER_COLOR}
                  ></span>
                </span>
                <span class="focus-app-time mono tnum">{fmtDuration(app.seconds)}</span>
              </div>
            {/each}
          </div>
        {/if}
      </section>
    </div>
  </div>
</div>

<style>
  .focus-overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    flex-direction: column;
    padding: 46px 44px 30px;
    background: var(--ns-canvas);
    overflow: hidden;
    animation: focus-in var(--ns-dur-slow) var(--ns-ease-enter);
  }

  @keyframes focus-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .focus-top {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    height: 30px;
    margin-bottom: 8px;
  }

  .focus-brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    color: var(--ns-text-secondary);
  }

  .exit-btn {
    height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px 0 10px;
    border-radius: var(--ns-radius-sm);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    color: var(--ns-text-secondary);
    font-size: 12px;
    font-weight: 500;
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .exit-btn:hover {
    background: var(--ns-raised);
    color: var(--ns-text);
  }

  .exit-btn kbd {
    margin-left: 3px;
    padding: 1px 4px;
    border: 1px solid var(--ns-line-subtle);
    border-radius: 5px;
    font-family: var(--ns-font-mono);
    font-size: 9px;
    color: var(--ns-text-tertiary);
  }

  .focus-body {
    flex: 1 1 auto;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    gap: clamp(20px, 3vw, 56px);
    align-items: stretch;
  }

  .focus-left {
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .focus-dial {
    flex: none;
    width: min(100%, 72vh, 760px);
    aspect-ratio: 1 / 1;
  }

  .focus-right {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 4px 0;
    overflow: hidden;
  }

  .focus-right h1 {
    margin: 3px 0 0;
    font-size: clamp(38px, 4.6vw, 64px);
    line-height: 1.02;
    font-weight: 600;
    letter-spacing: -0.035em;
    color: var(--ns-text);
  }

  .focus-total {
    margin-top: clamp(10px, 2vh, 22px);
    font-size: clamp(58px, 7.6vw, 108px);
    line-height: 0.95;
    font-weight: 600;
    letter-spacing: -0.055em;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .focus-total-sub {
    margin-top: 9px;
    font-size: 13px;
    line-height: 18px;
    color: var(--ns-text-secondary);
  }

  .focus-facts {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 13px 24px;
    margin-top: clamp(14px, 2.6vh, 26px);
    padding: 14px 0;
    border-top: 1px solid var(--ns-line-subtle);
    border-bottom: 1px solid var(--ns-line-subtle);
  }

  .focus-fact {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .focus-fact-value {
    font-size: 18px;
    line-height: 23px;
    font-weight: 600;
    letter-spacing: -0.3px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .focus-fact-sub {
    font-size: 11px;
    line-height: 15px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .focus-apps {
    margin-top: clamp(12px, 2.2vh, 22px);
    min-height: 0;
  }

  .focus-apps .section-head {
    margin-bottom: 7px;
  }

  .focus-app-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
    margin: 0 -6px;
  }

  .focus-app-row {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 5px 6px;
    border-radius: var(--ns-radius-xs);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .focus-app-row.active {
    background: var(--ns-raised);
  }

  .focus-app-name {
    flex: 0 1 auto;
    min-width: 0;
    max-width: 42%;
    font-size: 12.5px;
    line-height: 17px;
    font-weight: 500;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .focus-app-track {
    flex: 1 1 auto;
    min-width: 16px;
    height: 3px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .focus-app-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    opacity: 0.9;
  }

  .focus-app-time {
    flex: none;
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .focus-quiet {
    margin: 2px 0 0;
    font-size: 12.5px;
    color: var(--ns-text-secondary);
  }

  @media (max-width: 1060px) {
    .focus-overlay {
      padding: 42px 28px 24px;
    }
    .focus-body {
      gap: 18px;
    }
    .focus-right h1 {
      font-size: 36px;
    }
    .focus-total {
      font-size: 58px;
    }
    .focus-fact-sub {
      font-size: 10.5px;
    }
  }
</style>
