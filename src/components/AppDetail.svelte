<script lang="ts">
  import AppIcon from "./AppIcon.svelte";
  import Icon from "./Icon.svelte";
  import type { AppTotal, DayStats, Session } from "../lib/analytics";
  import { appColor, appName, OTHER_COLOR } from "../lib/apps";
  import { fmtDuration, fmtPct, fmtTime, fmtTimeRange } from "../lib/format";

  interface Props {
    day: DayStats;
    total: AppTotal;
    sessions: Session[];
    laneRank: number;
    isToday: boolean;
    highlightedSessionId?: string | null;
    onback: () => void;
    onhoversession: (session: Session | null) => void;
    onselectsession: (session: Session) => void;
  }

  let {
    day,
    total,
    sessions,
    laneRank,
    isToday,
    highlightedSessionId = null,
    onback,
    onhoversession,
    onselectsession,
  }: Props = $props();

  const color = $derived(laneRank >= 0 && laneRank < 5 ? appColor(total.app) : OTHER_COLOR);
  const span = $derived(day.endMs - day.startMs);
  const railSegments = $derived(
    sessions.map((session) => {
      const x = ((session.start - day.startMs) / span) * 300;
      const width = Math.max(1.8, ((session.end - session.start) / span) * 300);
      return { id: session.id, x: Math.min(300 - 1.8, x), width };
    }),
  );
  const averageSeconds = $derived(sessions.length > 0 ? total.seconds / sessions.length : 0);
  const longestSession = $derived(
    sessions.reduce<Session | null>((best, session) => (!best || session.seconds > best.seconds ? session : best), null),
  );
</script>

<button class="back-btn" onclick={onback} title="Back to all apps (Esc)">
  <Icon name="arrowleft" size={14} />
  <span>{isToday ? "Today’s apps" : "All apps"}</span>
  <kbd>esc</kbd>
</button>

<div class="detail-head">
  <AppIcon app={total.app} size={50} />
  <div class="detail-title">
    <h2>{appName(total.app)}</h2>
    <p>
      {fmtPct(total.share)} of {isToday ? "today" : "the day"} · {sessions.length}
      {sessions.length === 1 ? " session" : " sessions"}
    </p>
  </div>
</div>

<div class="detail-total tnum">{fmtDuration(total.seconds)}</div>
<div class="share-track" aria-hidden="true">
  <div
    class="share-fill"
    style:width={`${Math.max(total.share * 100, 2)}%`}
    style:background={color}
  ></div>
</div>

<section class="strip" aria-label="When this app was used">
  <div class="section-head">
    <span class="overline">Across the day</span>
    <span class="meta">24 hours</span>
  </div>
  <svg class="strip-svg" viewBox="0 0 300 16" aria-hidden="true">
    <line x1="0" y1="8" x2="300" y2="8" stroke="var(--ns-line-subtle)" stroke-width="1" />
    {#each [0, 75, 150, 225, 300] as x (x)}
      <line x1={x} y1="4.5" x2={x} y2="11.5" stroke="var(--ns-line)" stroke-width="1" />
    {/each}
    {#each railSegments as seg (seg.id)}
      <rect x={seg.x} y="5" width={seg.width} height="6" rx="3" fill={color} />
    {/each}
  </svg>
  <div class="strip-labels mono" aria-hidden="true">
    <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
  </div>
</section>

<div class="detail-stats">
  <div class="stat">
    <span class="overline">Longest stretch</span>
    <span class="stat-value tnum">{fmtDuration(total.longestSeconds)}</span>
    {#if longestSession}
      <span class="stat-sub mono">{fmtTimeRange(longestSession.start, longestSession.end)}</span>
    {/if}
  </div>
  <div class="stat">
    <span class="overline">Average stretch</span>
    <span class="stat-value tnum">{fmtDuration(averageSeconds)}</span>
    <span class="stat-sub">per session</span>
  </div>
  <div class="stat">
    <span class="overline">First opened</span>
    <span class="stat-value tnum">{fmtTime(total.firstStart)}</span>
    <span class="stat-sub">this day</span>
  </div>
  <div class="stat">
    <span class="overline">Last active</span>
    <span class="stat-value tnum">{fmtTime(total.lastEnd)}</span>
    <span class="stat-sub">this day</span>
  </div>
</div>

<section class="sessions-section">
  <div class="section-head">
    <span class="overline">Sessions</span>
    <span class="meta">{sessions.length} · chronological</span>
  </div>
  <div class="detail-sessions">
    {#each sessions as session (session.id)}
      <button
        class="detail-session"
        class:highlighted={highlightedSessionId === session.id}
        aria-label={`Inspect ${appName(session.app)} session from ${fmtTime(session.start)} to ${fmtTime(session.end)}, ${fmtDuration(session.seconds)}`}
        onpointerenter={() => onhoversession(session)}
        onpointerleave={() => onhoversession(null)}
        onfocus={() => onhoversession(session)}
        onblur={() => onhoversession(null)}
        onclick={() => onselectsession(session)}
      >
        <span class="ds-range mono">{fmtTimeRange(session.start, session.end)}</span>
        <span class="ds-track" aria-hidden="true">
          <span
            class="ds-fill"
            style:width={`${Math.max(3, (session.seconds / Math.max(1, longestSession?.seconds ?? 1)) * 100)}%`}
            style:background={color}
          ></span>
        </span>
        <span class="ds-dur mono tnum">{fmtDuration(session.seconds)}</span>
      </button>
    {/each}
  </div>
</section>

<style>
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
    font-family: var(--ns-font-mono);
    font-size: 9px;
    color: var(--ns-text-tertiary);
    border: 1px solid var(--ns-line-subtle);
    border-radius: 5px;
    padding: 1px 4px;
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
    margin: 0;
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
    margin-top: 20px;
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

  .strip {
    margin-top: 24px;
  }

  .strip .section-head {
    margin-bottom: 9px;
  }

  .strip-svg {
    display: block;
    width: 100%;
    height: 16px;
    overflow: visible;
  }

  .strip-labels {
    display: flex;
    justify-content: space-between;
    margin-top: 4px;
    font-size: 9.5px;
    line-height: 12px;
    color: var(--ns-text-tertiary);
  }

  .detail-stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px 18px;
    margin-top: 22px;
    padding-top: 18px;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .stat-value {
    font-size: 17px;
    line-height: 22px;
    font-weight: 550;
    letter-spacing: -0.25px;
    color: var(--ns-text);
  }

  .stat-sub {
    font-size: 10.5px;
    line-height: 14px;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sessions-section {
    margin-top: 24px;
    padding-top: 18px;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .detail-sessions {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 -8px;
  }

  .detail-session {
    display: grid;
    grid-template-columns: 86px minmax(30px, 1fr) 44px;
    align-items: center;
    gap: 10px;
    height: 32px;
    padding: 0 8px;
    border-radius: var(--ns-radius-xs);
    transition: background var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .detail-session:hover,
  .detail-session.highlighted {
    background: var(--ns-raised);
  }

  .detail-session.highlighted {
    box-shadow: inset 0 0 0 1px var(--ns-line);
  }

  .ds-range {
    font-size: 10.5px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }

  .detail-session.highlighted .ds-range,
  .detail-session:hover .ds-range {
    color: var(--ns-text);
  }

  .ds-track {
    height: 3px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-line-subtle);
    overflow: hidden;
  }

  .ds-fill {
    display: block;
    height: 100%;
    border-radius: inherit;
    opacity: 0.82;
  }

  .ds-dur {
    text-align: right;
    font-size: 10.5px;
    color: var(--ns-text-secondary);
    white-space: nowrap;
  }
</style>
