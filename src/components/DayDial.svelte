<script lang="ts">
  import type { DayStats, Session } from "../lib/analytics";
  import type { DialCenter, DialLane } from "../lib/dial";
  import { fmtDuration, fmtLongDate, fmtTime } from "../lib/format";

  interface Props {
    day: DayStats;
    lanes: DialLane[];
    center: DialCenter;
    highlightSessionId?: string | null;
    /** App whose lane stays bright while the rest recede. */
    focusApp?: string | null;
    /** Only pass a number when this day is today. */
    nowMs?: number | null;
    interactive?: boolean;
    onhoversession?: (session: Session | null) => void;
    onselectsession?: (session: Session) => void;
  }

  let {
    day,
    lanes,
    center,
    highlightSessionId = null,
    focusApp = null,
    nowMs = null,
    interactive = true,
    onhoversession,
    onselectsession,
  }: Props = $props();

  const SIZE = 600;
  const CX = 300;
  const CY = 300;
  const TAU = Math.PI * 2;
  const LABEL_R = 287.5;
  const LANE_OUTER_R = 248;
  const LANE_STEP = 25;
  const LANE_STROKE = 15;
  const NOW_INNER_R = 111;
  const NOW_OUTER_R = 254;

  const hourLabels = [0, 3, 6, 9, 12, 15, 18, 21] as const;

  const ticks = $derived(
    Array.from({ length: 96 }, (_, i) => {
      const angle = (i / 96) * TAU - Math.PI / 2;
      const isHour = i % 4 === 0;
      const isHalf = i % 2 === 0;
      const inner = isHour ? 257.5 : isHalf ? 261.5 : 263;
      const outer = isHour ? 269 : isHalf ? 266 : 265;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return {
        id: i,
        x1: CX + cos * inner,
        y1: CY + sin * inner,
        x2: CX + cos * outer,
        y2: CY + sin * outer,
        isHour,
      };
    }),
  );

  const labels = $derived(
    hourLabels.map((hour) => {
      const angle = (hour / 24) * TAU - Math.PI / 2;
      return {
        hour,
        x: CX + Math.cos(angle) * LABEL_R,
        y: CY + Math.sin(angle) * LABEL_R,
        major: hour % 6 === 0,
      };
    }),
  );

  const laneRects = $derived(
    lanes.map((lane, index) => ({
      lane,
      radius: LANE_OUTER_R - index * LANE_STEP,
    })),
  );

  const topAppIds = $derived(
    new Set(lanes.filter((lane) => lane.app !== null).map((lane) => lane.app as string)),
  );

  function laneFocus(lane: DialLane): "normal" | "focus" | "dim" {
    if (!focusApp) return "normal";
    if (lane.app === null) return topAppIds.has(focusApp) ? "dim" : "focus";
    return lane.app === focusApp ? "focus" : "dim";
  }

  function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
  }

  function polar(radius: number, fraction: number): [number, number] {
    const angle = fraction * TAU - Math.PI / 2;
    return [CX + Math.cos(angle) * radius, CY + Math.sin(angle) * radius];
  }

  function arcPaths(session: Session, radius: number): string[] {
    const span = day.endMs - day.startMs;
    let a = clamp01((session.start - day.startMs) / span);
    let b = clamp01((session.end - day.startMs) / span);
    if (b <= a) b = Math.min(1, a + 0.0004);
    if (b - a >= 0.9999) {
      const mid = a + (b - a) / 2;
      return [arcPath(a, mid, radius), arcPath(mid, b, radius)];
    }
    return [arcPath(a, b, radius)];
  }

  function arcPath(a: number, b: number, radius: number): string {
    const [x1, y1] = polar(radius, a);
    const [x2, y2] = polar(radius, b);
    const large = (b - a) * TAU > Math.PI ? 1 : 0;
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  const nowGeometry = $derived.by(() => {
    if (nowMs === null || nowMs < day.startMs || nowMs > day.endMs) return null;
    const frac = clamp01((nowMs - day.startMs) / (day.endMs - day.startMs));
    const [x1, y1] = polar(NOW_INNER_R, frac);
    const [x2, y2] = polar(NOW_OUTER_R, frac);
    return { x1, y1, x2, y2 };
  });

  const ariaLabel = $derived(
    `${fmtLongDate(day.key, true)} screen time dial. ${fmtDuration(day.totalSeconds)} across ${day.apps.length} apps.`,
  );
</script>

<div class="dial-wrap">
  <svg
    class="dial-svg"
    viewBox="0 0 {SIZE} {SIZE}"
    role="img"
    aria-label={ariaLabel}
    xmlns="http://www.w3.org/2000/svg"
  >
    <!-- Fine 15-minute instrument ring -->
    <g class="ticks" aria-hidden="true">
      {#each ticks as tick (tick.id)}
        <line
          x1={tick.x1}
          y1={tick.y1}
          x2={tick.x2}
          y2={tick.y2}
          stroke={tick.isHour ? "var(--ns-line-strong)" : "var(--ns-line)"}
          stroke-width={tick.isHour ? 1.1 : 0.9}
          opacity={tick.isHour ? 0.62 : 0.78}
        />
      {/each}
    </g>

    <!-- Hour labels -->
    <g aria-hidden="true">
      {#each labels as label (label.hour)}
        <text
          x={label.x}
          y={label.y}
          text-anchor="middle"
          dominant-baseline="central"
          class="dial-label"
          class:major={label.major}
        >
          {String(label.hour).padStart(2, "0")}
        </text>
      {/each}
    </g>

    <!-- Empty lanes for a quiet day -->
    {#if lanes.length === 0}
      {#each [0, 1, 2] as index (index)}
        <circle
          cx={CX}
          cy={CY}
          r={LANE_OUTER_R - index * LANE_STEP}
          fill="none"
          stroke="var(--ns-line-subtle)"
          stroke-width="1"
          opacity="0.8"
        />
      {/each}
    {/if}

    <!-- App lanes -->
    {#each laneRects as row (row.lane.app ?? "other")}
      {@const state = laneFocus(row.lane)}
      <circle
        cx={CX}
        cy={CY}
        r={row.radius}
        fill="none"
        stroke="var(--ns-line-subtle)"
        stroke-width="1"
        class="lane-rail"
        class:dim={state === "dim"}
      />
      {#each row.lane.sessions as session (session.id)}
        {@const isHot = highlightSessionId === session.id}
        {@const isSoft = highlightSessionId !== null && !isHot && state !== "dim"}
        {#each arcPaths(session, row.radius) as d, arcIndex (arcIndex)}
          <path
            d={d}
            fill="none"
            stroke={row.lane.color}
            stroke-width={LANE_STROKE}
            stroke-linecap="round"
            class="arc"
            class:hot={isHot}
            class:focus={state === "focus" && highlightSessionId === null}
            class:soft={isSoft}
            class:dim={state === "dim"}
            class:passive={!interactive}
            role={interactive ? "button" : undefined}
            aria-label={interactive ? `${row.lane.label}, ${fmtTime(session.start)} to ${fmtTime(session.end)}, ${fmtDuration(session.seconds)}` : undefined}
            onpointerenter={interactive ? () => onhoversession?.(session) : undefined}
            onpointerleave={interactive ? () => onhoversession?.(null) : undefined}
            onclick={interactive ? () => onselectsession?.(session) : undefined}
          />
        {/each}
      {/each}
    {/each}

    <!-- The now hand: gold means now -->
    {#if nowGeometry}
      <g class="now-hand" aria-hidden="true">
        <line
          x1={nowGeometry.x1}
          y1={nowGeometry.y1}
          x2={nowGeometry.x2}
          y2={nowGeometry.y2}
          class="now-line"
        />
        <circle cx={nowGeometry.x2} cy={nowGeometry.y2} r="8.5" class="now-halo" />
        <circle cx={nowGeometry.x2} cy={nowGeometry.y2} r="3.3" class="now-dot" />
      </g>
    {/if}
  </svg>

  <div class="dial-center">
    <div class="center-eyebrow">
      {#if center.color}
        <span class="center-dot" style:background={center.color}></span>
      {/if}
      <span class="center-eyebrow-text">{center.eyebrow}</span>
    </div>
    <div class="center-primary tnum">{center.primary}</div>
    <div class="center-secondary tnum">{center.secondary}</div>
  </div>
</div>

<style>
  .dial-wrap {
    position: relative;
    width: 100%;
    height: 100%;
    container-type: size;
    user-select: none;
  }

  .dial-svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .dial-label {
    font-family: var(--ns-font-mono);
    font-size: 13px;
    font-weight: 500;
    fill: var(--ns-text-tertiary);
    letter-spacing: 0.1px;
    opacity: 0.76;
    user-select: none;
  }

  .dial-label.major {
    font-size: 15px;
    fill: var(--ns-text-secondary);
    opacity: 0.95;
  }

  .lane-rail {
    transition: opacity var(--ns-dur-base) var(--ns-ease-standard);
  }

  .lane-rail.dim {
    opacity: 0.35;
  }

  .arc {
    opacity: 0.95;
    cursor: pointer;
    transition:
      opacity var(--ns-dur-fast) var(--ns-ease-standard),
      stroke-width var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .arc.focus {
    opacity: 1;
  }

  .arc.soft {
    opacity: 0.34;
  }

  .arc.dim {
    opacity: 0.13;
  }

  .arc.hot {
    opacity: 1;
    stroke-width: 17px;
  }

  .arc.passive {
    pointer-events: none;
  }

  .now-line {
    stroke: var(--ns-accent);
    stroke-width: 1.6;
    stroke-linecap: round;
  }

  .now-halo {
    fill: var(--ns-accent);
    opacity: 0.14;
  }

  .now-dot {
    fill: var(--ns-accent);
  }

  .now-hand {
    pointer-events: none;
  }

  .dial-center {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 36.5%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    pointer-events: none;
    gap: 0.45cqw;
  }

  .center-eyebrow {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 1.1cqw;
    max-width: 100%;
    min-width: 0;
  }

  .center-dot {
    width: clamp(5px, 1.15cqw, 8px);
    height: clamp(5px, 1.15cqw, 8px);
    flex: none;
    border-radius: var(--ns-radius-full);
  }

  .center-eyebrow-text {
    font-family: var(--ns-font-sans);
    font-size: clamp(9px, 1.72cqw, 12px);
    line-height: 1.25;
    font-weight: 600;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .center-primary {
    font-family: var(--ns-font-sans);
    font-size: 8.9cqw;
    line-height: 1.02;
    font-weight: 600;
    letter-spacing: -0.04em;
    color: var(--ns-text);
    white-space: nowrap;
    max-width: 100%;
  }

  .center-secondary {
    font-family: var(--ns-font-mono);
    font-size: clamp(10px, 2.15cqw, 13px);
    line-height: 1.3;
    font-weight: 450;
    color: var(--ns-text-secondary);
    white-space: nowrap;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
