<script lang="ts">
  import Icon from "./Icon.svelte";
  import Mark from "./Mark.svelte";
  import type { LoadError, Theme } from "../lib/types";

  interface Props {
    error: LoadError;
    checking: boolean;
    theme: Theme;
    onretry: () => void;
    onopen: () => void;
    ontoggletheme: (theme: Theme) => void;
  }

  let { error, checking, theme, onretry, onopen, ontoggletheme }: Props = $props();

  const CX = 280;
  const CY = 280;
  const TAU = Math.PI * 2;
  const LABEL_R = 262;
  const LANE_RADII = [226, 198, 170, 142];
  const HOUR_LABELS = [0, 3, 6, 9, 12, 15, 18, 21];

  const ticks = Array.from({ length: 96 }, (_, i) => {
    const angle = (i / 96) * TAU - Math.PI / 2;
    const isHour = i % 4 === 0;
    const isHalf = i % 2 === 0;
    const inner = isHour ? 240 : isHalf ? 244.5 : 246;
    const outer = isHour ? 252 : isHalf ? 249 : 248;
    return {
      id: i,
      x1: CX + Math.cos(angle) * inner,
      y1: CY + Math.sin(angle) * inner,
      x2: CX + Math.cos(angle) * outer,
      y2: CY + Math.sin(angle) * outer,
      isHour,
    };
  });

  const labels = HOUR_LABELS.map((hour) => {
    const angle = (hour / 24) * TAU - Math.PI / 2;
    return {
      hour,
      x: CX + Math.cos(angle) * LABEL_R,
      y: CY + Math.sin(angle) * LABEL_R,
      major: hour % 6 === 0,
    };
  });

  const permissionDenied = $derived(error.code === "permission_denied");
  const missingLedger = $derived(error.code === "not_found");
  const heading = $derived(
    permissionDenied
      ? "See the shape of your day."
      : missingLedger
        ? "The Screen Time ledger isn’t here yet."
        : "Sundial couldn’t read Screen Time.",
  );
  const lede = $derived(
    permissionDenied
      ? "Sundial turns the Screen Time ledger your Mac already keeps into a living 24-hour dial. Grant Full Disk Access so it can read that file — nothing leaves this Mac."
      : missingLedger
        ? "Sundial looks for macOS’s local Screen Time ledger. Open an app for a moment, then check again."
        : "Sundial hit a snag while opening the local Screen Time ledger. Your data is untouched. Try again in a moment.",
  );
  const statusLine = $derived(
    permissionDenied
      ? "Waiting for Full Disk Access. Sundial checks again on its own."
      : checking
        ? "Checking access…"
        : "Sundial will look again when you choose Check again.",
  );
</script>

<div class="permission">
  <header class="perm-top">
    <div class="perm-brand">
      <Mark size={24} />
      <span class="perm-brand-name">Sundial</span>
    </div>
    <button
      class="perm-theme"
      onclick={() => ontoggletheme(theme === "night" ? "daylight" : "night")}
      title={theme === "night" ? "Switch to Daylight" : "Switch to Night"}
    >
      <Icon name={theme === "night" ? "sun" : "moon"} size={14} />
      <span>{theme === "night" ? "Daylight" : "Night"}</span>
    </button>
  </header>

  <div class="perm-body">
    <section class="perm-copy" aria-label="Screen Time access">
      <div class="overline">{permissionDenied ? "Screen Time access" : "Screen Time ledger"}</div>
      <h1>{heading}</h1>
      <p class="perm-lede">{lede}</p>

      {#if permissionDenied}
        <ol class="perm-steps">
          <li>
            <span class="step-num mono">1</span>
            <div class="step-copy">
              <div class="step-title">Open Full Disk Access</div>
              <div class="step-sub">System Settings opens on the right pane. Nothing else is needed there.</div>
            </div>
          </li>
          <li>
            <span class="step-num mono">2</span>
            <div class="step-copy">
              <div class="step-title">Turn on Sundial</div>
              <div class="step-sub">Flip the switch beside Sundial in the list.</div>
            </div>
          </li>
          <li>
            <span class="step-num mono">3</span>
            <div class="step-copy">
              <div class="step-title">Come back here</div>
              <div class="step-sub">Sundial notices access and opens your day automatically.</div>
            </div>
          </li>
        </ol>
      {/if}

      <div class="perm-actions">
        {#if permissionDenied}
          <button class="primary-btn" onclick={onopen} title="Open Full Disk Access in System Settings">
            <span>Open Full Disk Access</span>
            <Icon name="external-link" size={15} />
          </button>
          <button class="secondary-btn" onclick={onretry} disabled={checking} title="Check Screen Time access again">
            <Icon name="refresh" size={14} />
            <span>{checking ? "Checking…" : "Check again"}</span>
          </button>
        {:else if missingLedger}
          <button class="primary-btn" onclick={onretry} disabled={checking} title="Check for the Screen Time ledger again">
            <Icon name="refresh" size={14} />
            <span>{checking ? "Checking…" : "Check again"}</span>
          </button>
        {:else}
          <button class="secondary-btn" onclick={onretry} disabled={checking} title="Check Screen Time access again">
            <Icon name="refresh" size={14} />
            <span>{checking ? "Checking…" : "Check again"}</span>
          </button>
        {/if}
      </div>

      <p class="perm-status" aria-live="polite">
        <span class="status-mark" class:warn={!permissionDenied} aria-hidden="true"></span>
        <span>{statusLine}</span>
      </p>
      {#if !permissionDenied && error.detail}
        <p class="perm-detail mono">{error.detail}</p>
      {/if}

      <div class="perm-privacy">
        <Icon name="shield" size={15} />
        <span>Local only. No account, no network calls, no upload.</span>
      </div>
    </section>

    <section class="perm-visual" aria-hidden="true">
      <div class="perm-dial">
        <svg viewBox="0 0 560 560" class="perm-svg">
          {#each ticks as tick (tick.id)}
            <line
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              stroke={tick.isHour ? "var(--ns-line-strong)" : "var(--ns-line)"}
              stroke-width={tick.isHour ? 1.1 : 0.9}
              opacity={tick.isHour ? 0.5 : 0.7}
            />
          {/each}
          {#each labels as label (label.hour)}
            <text
              x={label.x}
              y={label.y}
              text-anchor="middle"
              dominant-baseline="central"
              class="perm-label"
              class:major={label.major}
            >
              {String(label.hour).padStart(2, "0")}
            </text>
          {/each}
          {#each LANE_RADII as radius (radius)}
            <circle cx={CX} cy={CY} r={radius} fill="none" stroke="var(--ns-line-subtle)" stroke-width="1" />
          {/each}
          <circle cx={CX} cy={CY} r="98" fill="var(--ns-surface)" stroke="var(--ns-line)" stroke-width="1" />
          <circle cx={CX} cy={CY} r="88" fill="none" stroke="var(--ns-accent)" stroke-width="1.2" opacity="0.38" />
        </svg>
        <div class="perm-center">
          <span class="perm-shield"><Icon name="shield" size={38} stroke={1.5} /></span>
          <span class="perm-center-label overline">Local only</span>
        </div>
      </div>
    </section>
  </div>
</div>

<style>
  .permission {
    height: 100%;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 48px 40px 28px;
    background: var(--ns-canvas);
  }

  .perm-top {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    height: 30px;
  }

  .perm-brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
  }

  .perm-brand-name {
    font-size: 17px;
    line-height: 24px;
    font-weight: 600;
    letter-spacing: -0.35px;
    color: var(--ns-text);
  }

  .perm-theme {
    height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 11px;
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

  .perm-theme:hover {
    background: var(--ns-raised);
    color: var(--ns-text);
  }

  .perm-body {
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: minmax(0, 1.06fr) minmax(0, 0.94fr);
    align-items: center;
    gap: clamp(28px, 5vw, 80px);
    max-width: 1280px;
    width: 100%;
    margin: 0 auto;
    padding: 30px 0 12px;
  }

  .perm-copy {
    min-width: 0;
    max-width: 590px;
    justify-self: end;
    width: 100%;
  }

  .perm-copy h1 {
    margin: 10px 0 0;
    font-size: clamp(36px, 4.2vw, 52px);
    line-height: 1.04;
    font-weight: 600;
    letter-spacing: -0.035em;
    color: var(--ns-text);
    max-width: 13ch;
  }

  .perm-lede {
    margin: 17px 0 0;
    max-width: 50ch;
    font-size: 14.5px;
    line-height: 22px;
    color: var(--ns-text-secondary);
  }

  .perm-steps {
    list-style: none;
    margin: 24px 0 0;
    padding: 0;
    max-width: 470px;
    display: flex;
    flex-direction: column;
  }

  .perm-steps li {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 11px 0;
    border-top: 1px solid var(--ns-line-subtle);
  }

  .perm-steps li:first-child {
    border-top: 0;
    padding-top: 2px;
  }

  .step-num {
    flex: none;
    width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin-top: 1px;
    border-radius: var(--ns-radius-full);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line);
    color: var(--ns-text-secondary);
    font-size: 10px;
  }

  .step-copy {
    min-width: 0;
  }

  .step-title {
    font-size: 13px;
    line-height: 18px;
    font-weight: 550;
    color: var(--ns-text);
  }

  .step-sub {
    margin-top: 2px;
    font-size: 12px;
    line-height: 17px;
    color: var(--ns-text-secondary);
  }

  .perm-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 9px;
    margin-top: 24px;
  }

  .primary-btn,
  .secondary-btn {
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 0 14px;
    border-radius: var(--ns-radius-sm);
    font-size: 12.5px;
    font-weight: 600;
    transition:
      background var(--ns-dur-fast) var(--ns-ease-standard),
      filter var(--ns-dur-fast) var(--ns-ease-standard),
      color var(--ns-dur-fast) var(--ns-ease-standard);
  }

  .primary-btn {
    background: var(--ns-accent);
    color: var(--ns-on-accent);
  }

  .primary-btn:hover {
    filter: brightness(1.06);
  }

  .primary-btn:active {
    background: var(--ns-accent-pressed);
  }

  .secondary-btn {
    color: var(--ns-text);
    background: var(--ns-surface);
    box-shadow: inset 0 0 0 1px var(--ns-line);
  }

  .secondary-btn:hover:not(:disabled) {
    background: var(--ns-raised);
  }

  .secondary-btn:disabled {
    color: var(--ns-text-tertiary);
  }

  .perm-status {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 15px 0 0;
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-tertiary);
  }

  .status-mark {
    width: 5px;
    height: 5px;
    flex: none;
    border-radius: var(--ns-radius-full);
    background: var(--ns-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--ns-accent) 16%, transparent);
  }

  .status-mark.warn {
    background: var(--ns-danger);
    box-shadow: none;
  }

  .perm-detail {
    margin: 8px 0 0;
    font-size: 10.5px;
    line-height: 15px;
    color: var(--ns-text-tertiary);
    word-break: break-word;
  }

  .perm-privacy {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-top: 22px;
    padding-top: 14px;
    border-top: 1px solid var(--ns-line-subtle);
    font-size: 11.5px;
    line-height: 16px;
    color: var(--ns-text-tertiary);
  }

  .perm-privacy :global(svg) {
    color: var(--ns-text-secondary);
  }

  .perm-visual {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .perm-dial {
    position: relative;
    width: min(100%, 560px);
    aspect-ratio: 1 / 1;
  }

  .perm-svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .perm-label {
    font-family: var(--ns-font-mono);
    font-size: 10px;
    font-weight: 500;
    fill: var(--ns-text-tertiary);
    opacity: 0.62;
  }

  .perm-label.major {
    font-size: 11.5px;
    fill: var(--ns-text-secondary);
    opacity: 0.9;
  }

  .perm-center {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 31%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    text-align: center;
  }

  .perm-shield {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--ns-accent-ink);
  }

  .perm-center-label {
    color: var(--ns-text-tertiary);
    white-space: nowrap;
    font-size: 9px;
    letter-spacing: 1.2px;
  }

  @media (max-width: 1080px) {
    .permission {
      padding: 44px 28px 24px;
    }
    .perm-body {
      gap: 24px;
      grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
    }
    .perm-copy h1 {
      font-size: 36px;
    }
  }
</style>
