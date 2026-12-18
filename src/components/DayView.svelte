<script lang="ts">
  import Icon from "./Icon.svelte";
  import AppIcon from "./AppIcon.svelte";
  import DayDial from "./DayDial.svelte";
  import AppDetail from "./AppDetail.svelte";
  import type { DayModel, DayStats, LiveState, Session } from "../lib/analytics";
  import { appColor, appName, OTHER_COLOR } from "../lib/apps";
  import {
    fmtDateUpper,
    fmtDuration,
    fmtNumber,
    fmtPct,
    fmtTime,
    fmtTimeRange,
    fmtWeekday,
    parseDayKey,
  } from "../lib/format";
  import { daySignals } from "../lib/signals";
  import type { DialCenter, DialLane } from "../lib/dial";

  interface Props {
    model: DayModel;
    day: DayStats;
    todayKey: string;
    clockMs: number;
    live: LiveState;
    onprev: () => void;
    onnext: () => void;
    ontoday: () => void;
    onfocus: () => void;
  }

  let { model, day, todayKey, clockMs, live, onprev, onnext, ontoday, onfocus }: Props = $props();

  let selectedApp = $state<string | null>(null);
  let pinnedSessionId = $state<string | null>(null);
  let hoveredSessionId = $state<string | null>(null);

  const isToday = $derived(day.key === todayKey);
  const title = $derived(isToday ? "Today" : fmtWeekday(day.key));
  const overline = $derived(
    isToday ? `${fmtWeekday(day.key).toUpperCase()} · ${fmtDateUpper(day.key)}` : fmtDateUpper(day.key),
  );

  const sessionById = $derived(new Map(day.sessions.map((session) => [session.id, session])));
  const hoveredSession = $derived(hoveredSessionId ? (sessionById.get(hoveredSessionId) ?? null) : null);
  const pinnedSession = $derived(pinnedSessionId ? (sessionById.get(pinnedSessionId) ?? null) : null);

  const selectedTotal = $derived(selectedApp ? (day.apps.find((app) => app.app === selectedApp) ?? null) : null);
  const selectedLaneRank = $derived(
    selectedApp ? day.apps.findIndex((app) => app.app === selectedApp) : -1,
  );
  const selectedSessions = $derived(
    selectedApp ? day.sessions.filter((session) => session.app === selectedApp) : [],
  );

  const lanes = $derived.by<DialLane[]>(() => {
    const top = day.apps.slice(0, 5);
    const topIds = new Set(top.map((app) => app.app));
    const out: DialLane[] = top.map((app) => ({
      app: app.app,
      label: appName(app.app),
      color: appColor(app.app),
      sessions: day.sessions.filter((session) => session.app === app.app),
      totalSeconds: app.seconds,
    }));
    if (day.apps.length > 5) {
      const others = day.apps.slice(5);
      out.push({
        app: null,
        label: "Other",
        color: OTHER_COLOR,
        sessions: day.sessions.filter((session) => !topIds.has(session.app)),
        totalSeconds: others.reduce((sum, app) => sum + app.seconds, 0),
      });
    }
    return out;
  });

  const focusApp = $derived(hoveredSession?.app ?? pinnedSession?.app ?? selectedApp ?? null);
  const highlightSessionId = $derived(hoveredSessionId ?? pinnedSessionId ?? null);

  function sessionCenter(session: Session): DialCenter {
    return {
      eyebrow: appName(session.app),
      primary: fmtDuration(session.seconds),
      secondary: fmtTimeRange(session.start, session.end),
      color: appColor(session.app),
    };
  }

  const center = $derived.by<DialCenter>(() => {
    if (hoveredSession) return sessionCenter(hoveredSession);
    if (pinnedSession) return sessionCenter(pinnedSession);
    if (selectedTotal) {
      return {
        eyebrow: appName(selectedTotal.app),
        primary: fmtDuration(selectedTotal.seconds),
        secondary: `${fmtPct(selectedTotal.share)} of day · ${selectedTotal.sessions} ${selectedTotal.sessions === 1 ? "session" : "sessions"}`,
        color: appColor(selectedTotal.app),
      };
    }
    return {
      eyebrow: isToday ? "Today so far" : "Time on screen",
      primary: fmtDuration(day.totalSeconds),
      secondary:
        day.apps.length > 0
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

  const signals = $derived(daySignals(day, model, todayKey, clockMs, isToday));

  function clearSelection() {
    selectedApp = null;
    pinnedSessionId = null;
    hoveredSessionId = null;
  }

  function selectApp(app: string) {
    selectedApp = app;
    pinnedSessionId = null;
    hoveredSessionId = null;
  }

  function selectSession(session: Session) {
    selectedApp = session.app;
    pinnedSessionId = session.id;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && (selectedApp || pinnedSessionId)) {
      clearSelection();
    }
  }

  const nowClock = $derived(fmtTime(clockMs));
</script>

<svelte:window onkeydown={handleKeydown} />

<main class="center-pane day-center">
  <header class="day-head">
    <div class="day-title">
      <div class="overline">{overline}</div>
      <h1>{title}</h1>
    </div>
    <div class="day-actions">
      <div class="nav-group" role="group" aria-label="Move between days">
        <button class="icon-btn" onclick={onprev} aria-label="Previous day" title="Previous day (←)">
          <Icon name="chevron-left" size={17} />
        </button>
        <button
          class="icon-btn"
          onclick={onnext}
          disabled={isToday}
          aria-label="Next day"
          title={isToday ? "Today is the latest day" : "Next day (→)"}
        >
          <Icon name="chevron-right" size={17} />
        </button>
      </div>
      {#if !isToday}
        <button class="today-btn" onclick={ontoday} title="Back to today (T)">Today</button>
      {/if}
      <button class="focus-btn" onclick={onfocus} title="Focus view (F)">
        <Icon name="maximize" size={14} />
        <span>Focus</span>
      </button>
    </div>
  </header>

  <div class="dial-stage">
    <DayDial
      {day}
      {lanes}
      {center}
      {highlightSessionId}
      {focusApp}
      nowMs={isToday ? clockMs : null}
      onhoversession={(session) => (hoveredSessionId = session ? session.id : null)}
      onselectsession={selectSession}
    />
  </div>

  <div class="facts" aria-label="Day facts">
    {#each facts as fact (fact.label)}
      <div class="fact">
        <span class="overline">{fact.label}</span>
        <span class="fact-value tnum">{fact.value}</span>
        <span class="fact-sub" title={fact.sub}>{fact.sub}</span>
      </div>
    {/each}
  </div>

  <section class="ledger" aria-label="Day ledger">
    <div class="ledger-head">
      <span class="overline">The day, in order</span>
      <span class="ledger-meta mono">{day.sessions.length} sessions · {day.apps.length} apps</span>
    </div>
    <div class="ledger-scroll">
      {#if day.sessions.length === 0}
        <div class="ledger-empty">
          <div class="empty-title">{isToday ? "Nothing recorded yet today." : "No screen time recorded on this day."}</div>
          <div class="empty-body">
            {isToday
              ? "Sundial fills in as you use apps. The dial is ready when you are."
              : "A quiet day. Pick another date from the calendar, or step with ← and →."}
          </div>
        </div>
      {:else}
        {#each day.sessions as session (session.id)}
          {@const share = day.longest ? Math.max(2, (session.seconds / day.longest.seconds) * 100) : 0}
          <button
            class="session-row"
            class:hot={hoveredSessionId === session.id}
            class:pinned={pinnedSessionId === session.id}
            aria-label={`Inspect ${appName(session.app)} stretch from ${fmtTime(session.start)} to ${fmtTime(session.end)}, ${fmtDuration(session.seconds)}`}
            onpointerenter={() => (hoveredSessionId = session.id)}
            onpointerleave={() => {
              if (hoveredSessionId === session.id) hoveredSessionId = null;
            }}
            onfocus={() => (hoveredSessionId = session.id)}
            onblur={() => {
              if (hoveredSessionId === session.id) hoveredSessionId = null;
            }}
            onclick={() => selectSession(session)}
          >
            <span class="row-time mono">{fmtTime(session.start)}</span>
            <AppIcon app={session.app} size={22} />
            <span class="row-name">{appName(session.app)}</span>
            <span class="row-track" aria-hidden="true">
              <span
                class="row-fill"
                style:width={`${share}%`}
                style:background={appColor(session.app)}
              ></span>
            </span>
            <span class="row-dur mono tnum">{fmtDuration(session.seconds)}</span>
            <span class="row-chev" aria-hidden="true">
              <Icon name="chevron-right" size={13} />
            </span>
          </button>
        {/each}
      {/if}
    </div>
  </section>
</main>

<aside class="inspector" aria-label={selectedTotal ? `${appName(selectedTotal.app)} detail` : "Day context"}>
  {#if selectedTotal}
    <AppDetail
      {day}
      total={selectedTotal}
      sessions={selectedSessions}
      laneRank={selectedLaneRank}
      {isToday}
      highlightedSessionId={highlightSessionId}
      onback={clearSelection}
      onhoversession={(session) => (hoveredSessionId = session ? session.id : null)}
      onselectsession={selectSession}
    />
  {:else}
    <div class="inspector-body">
      {#if isToday}
        <section class="now-card" aria-label="Now">
          {#if live.state === "running"}
            <div class="now-top">
              <span class="live-label"><span class="live-dot" aria-hidden="true"></span>Now</span>
              <span class="now-clock mono">{nowClock}</span>
            </div>
            <div class="now-main">
              <AppIcon app={live.app} size={36} />
              <div class="now-text">
                <div class="now-app">{appName(live.app)}</div>
                <div class="now-sub">
                  Since {fmtTime(live.start)} · {fmtDuration(live.seconds)} so far
                </div>
              </div>
            </div>
          {:else}
            <div class="now-top">
              <span class="live-label quiet">Quiet now</span>
              <span class="now-clock mono">{nowClock}</span>
            </div>
            <div class="now-main">
              <div class="quiet-icon" aria-hidden="true"><Icon name="moon" size={17} /></div>
              <div class="now-text">
                <div class="now-app quiet-title">No app in front</div>
                <div class="now-sub">
                  {#if live.lastEnd && live.lastApp}
                    Last activity at {fmtTime(live.lastEnd)} in {appName(live.lastApp)}.
                  {:else}
                    Nothing recorded yet today.
                  {/if}
                </div>
              </div>
            </div>
          {/if}
        </section>
      {/if}

      <section class="apps-section" aria-label="Apps">
        <div class="section-head">
          <span class="overline">{isToday ? "Apps today" : "Apps this day"}</span>
          <span class="meta">{day.apps.length} {day.apps.length === 1 ? "app" : "apps"}</span>
        </div>
        {#if day.apps.length === 0}
          <p class="quiet-copy">
            {isToday
              ? "Apps will appear here as you use them."
              : "No apps recorded on this day."}
          </p>
        {:else}
          <div class="app-list">
            {#each day.apps as app, index (app.app)}
              <button
                class="app-row"
                class:selected={selectedApp === app.app}
                onclick={() => selectApp(app.app)}
                title={`Inspect ${appName(app.app)}`}
              >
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
                      style:background={index < 5 ? appColor(app.app) : OTHER_COLOR}
                    ></span>
                  </span>
                </span>
              </button>
            {/each}
          </div>
        {/if}
      </section>

      {#if signals.length > 0}
        <section class="signals-section" aria-label="Signals">
          <div class="section-head">
            <span class="overline">Signals</span>
            <span class="meta">from this day</span>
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
    </div>
  {/if}
</aside>

<style>
  .day-center {
    --dial-size: clamp(336px, 50vh, 560px);
  }

  .day-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    min-height: 46px;
    margin-bottom: 2px;
  }

  .day-title {
    min-width: 0;
  }

  .day-title h1 {
    margin: 2px 0 0;
    font-size: 28px;
    line-height: 32px;
    font-weight: 600;
    letter-spacing: -0.65px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .day-actions {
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

  .today-btn,
  .focus-btn {
    height: 30px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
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

  .today-btn:hover,
  .focus-btn:hover {
    background: var(--ns-raised);
    color: var(--ns-text);
  }

  .dial-stage {
    flex: none;
    align-self: center;
    width: var(--dial-size);
    height: var(--dial-size);
    max-width: 100%;
    margin: 2px 0 4px;
  }

  .facts {
    flex: none;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    padding: 10px 0 11px;
    border-top: 1px solid var(--ns-line-subtle);
    border-bottom: 1px solid var(--ns-line-subtle);
    margin-bottom: 10px;
  }

  .fact {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 0 13px;
    border-left: 1px solid var(--ns-line-subtle);
  }

  .fact:first-child {
    border-left: 0;
    padding-left: 2px;
  }

  .fact:last-child {
    padding-right: 2px;
  }

  .fact-value {
    font-size: 17px;
    line-height: 21px;
    font-weight: 600;
    letter-spacing: -0.3px;
    color: var(--ns-text);
    white-space: nowrap;
  }

  .fact-sub {
    font-size: 11px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ledger {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .ledger-head {
    flex: none;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 5px;
  }

  .ledger-meta {
    font-size: 10.5px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .ledger-scroll {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-right: -6px;
    padding-right: 6px;
  }

  .session-row {
    flex: none;
    display: grid;
    grid-template-columns: 43px 22px minmax(0, 1fr) 76px 44px 14px;
    align-items: center;
    gap: 9px;
    height: 35px;
    padding: 0 8px;
    border-radius: var(--ns-radius-sm);
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      box-shadow var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .session-row:hover,
  .session-row.hot,
  .session-row.pinned {
    background: var(--ns-raised);
  }

  .session-row.pinned {
    box-shadow: inset 0 0 0 1px var(--ns-line);
  }

  .row-time {
    font-size: 10.5px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
  }

  .session-row:hover .row-time,
  .session-row.hot .row-time,
  .session-row.pinned .row-time {
    color: var(--ns-text-secondary);
  }

  .row-name {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ns-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .session-row:hover .row-name,
  .session-row.hot .row-name,
  .session-row.pinned .row-name {
    color: var(--ns-text);
  }

  .row-track {
    height: 3px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .row-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    opacity: 0.84;
  }

  .row-dur {
    text-align: right;
    font-size: 10.5px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .row-chev {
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

  .session-row:hover .row-chev,
  .session-row.pinned .row-chev {
    opacity: 1;
    transform: translateX(0);
  }

  .ledger-empty {
    padding: 20px 2px 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .empty-title {
    font-size: 15px;
    line-height: 21px;
    font-weight: 550;
    color: var(--ns-text);
  }

  .empty-body {
    max-width: 48ch;
    font-size: 12.5px;
    line-height: 18px;
    color: var(--ns-text-secondary);
  }

  .inspector-body {
    display: flex;
    flex-direction: column;
    gap: 22px;
  }

  .now-card {
    background: var(--ns-surface);
    border: 1px solid var(--ns-line);
    border-radius: var(--ns-radius-md);
    padding: 14px 15px 15px;
  }

  .now-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .live-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    line-height: 14px;
    font-weight: 600;
    letter-spacing: 0.9px;
    text-transform: uppercase;
    color: var(--ns-accent-ink);
  }

  .live-label.quiet {
    color: var(--ns-text-tertiary);
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ns-accent) 16%, transparent);
  }

  .now-clock {
    font-size: 10.5px;
    color: var(--ns-text-tertiary);
  }

  .now-main {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 12px;
    min-width: 0;
  }

  .now-text {
    min-width: 0;
    flex: 1;
  }

  .now-app {
    font-size: 20px;
    line-height: 25px;
    font-weight: 600;
    letter-spacing: -0.35px;
    color: var(--ns-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .now-app.quiet-title {
    font-size: 15.5px;
    line-height: 21px;
    font-weight: 550;
    letter-spacing: -0.15px;
  }

  .now-sub {
    margin-top: 2px;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-secondary);
  }

  .quiet-icon {
    width: 36px;
    height: 36px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ns-radius-sm);
    background: var(--ns-canvas);
    box-shadow: inset 0 0 0 1px var(--ns-line-subtle);
    color: var(--ns-text-tertiary);
  }

  .quiet-copy {
    margin: 2px 0 0;
    font-size: 12.5px;
    line-height: 18px;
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
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      box-shadow var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .app-row:hover {
    background: color-mix(in srgb, var(--ns-surface) 82%, transparent);
  }

  .app-row.selected {
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line);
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

  @media (max-width: 1220px) {
    .day-title h1 {
      font-size: 25px;
      line-height: 29px;
    }
    .focus-btn span {
      display: none;
    }
    .focus-btn {
      width: 30px;
      padding: 0;
    }
    .session-row {
      grid-template-columns: 40px 21px minmax(0, 1fr) 42px 13px;
    }
    .row-track {
      display: none;
    }
    .fact {
      padding: 0 9px;
    }
    .fact:first-child {
      padding-left: 2px;
    }
    .fact:last-child {
      padding-right: 2px;
    }
    .fact-sub {
      font-size: 10.5px;
    }
  }
</style>
