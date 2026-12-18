<script lang="ts">
  import { onMount } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import Sidebar from "./components/Sidebar.svelte";
  import DayView from "./components/DayView.svelte";
  import RhythmView from "./components/RhythmView.svelte";
  import InsightsView from "./components/InsightsView.svelte";
  import FocusView from "./components/FocusView.svelte";
  import PermissionView from "./components/PermissionView.svelte";
  import Mark from "./components/Mark.svelte";
  import { buildDayModel, getDayStats, getLiveNow, type LiveState } from "./lib/analytics";
  import { addDaysKey, dayKeyOf, startOfWeekKey } from "./lib/format";
  import type { AppView, LoadError, Theme, UsageSnapshot } from "./lib/types";

  const IDLE_LIVE: LiveState = { state: "idle", lastEnd: null, lastApp: null };

  let snapshot = $state<UsageSnapshot | null>(null);
  let loadError = $state<LoadError | null>(null);
  let loading = $state(true);
  let checking = $state(false);
  let refreshing = $state(false);
  let refreshFailed = $state(false);
  let autoChecking = false;
  let lastUpdated = $state<number>(Date.now());
  let clockMs = $state<number>(Date.now());
  let view = $state<AppView>("day");
  let selectedKey = $state<string>(dayKeyOf(Date.now()));
  let weekStart = $state<string>(startOfWeekKey(dayKeyOf(Date.now())));
  let theme = $state<Theme>("night");
  let focusMode = $state(false);

  const model = $derived(snapshot ? buildDayModel(snapshot.events, clockMs) : null);
  const todayKey = $derived(model?.todayKey ?? dayKeyOf(clockMs));
  const todayStats = $derived(model ? getDayStats(model, todayKey) : null);
  const live = $derived(snapshot && todayStats ? getLiveNow(snapshot.events, todayStats, clockMs) : IDLE_LIVE);
  const focusDay = $derived(model ? getDayStats(model, selectedKey) : null);

  function normalizeError(err: unknown): LoadError {
    if (err && typeof err === "object" && "code" in err && "message" in err) {
      return err as LoadError;
    }
    return {
      code: "unknown",
      message: "Sundial couldn’t load Screen Time.",
      detail: typeof err === "string" ? err : String(err ?? ""),
    };
  }

  function applyTheme(next: Theme) {
    theme = next;
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("sundial.theme", next);
    } catch {
      // Theme still applies for this session if storage is unavailable.
    }
  }

  function adoptSnapshot(result: UsageSnapshot) {
    const first = snapshot === null;
    snapshot = result;
    loadError = null;
    refreshFailed = false;
    clockMs = Date.now();
    lastUpdated = clockMs;
    if (first) {
      const today = dayKeyOf(clockMs);
      selectedKey = today;
      weekStart = startOfWeekKey(today);
    }
  }

  async function runLoad(mode: "initial" | "refresh" | "check") {
    if (mode === "initial") {
      loading = true;
    } else if (mode === "refresh") {
      if (refreshing) return;
      refreshing = true;
    } else {
      if (checking) return;
      checking = true;
    }
    try {
      const result = await invoke<UsageSnapshot>("load_usage");
      adoptSnapshot(result);
    } catch (err) {
      const normalized = normalizeError(err);
      if (snapshot === null) {
        loadError = normalized;
      } else {
        refreshFailed = true;
      }
    } finally {
      loading = false;
      refreshing = false;
      checking = false;
    }
  }

  async function autoRecheck() {
    if (autoChecking || checking || snapshot !== null) return;
    autoChecking = true;
    try {
      const result = await invoke<UsageSnapshot>("load_usage");
      adoptSnapshot(result);
    } catch (err) {
      loadError = normalizeError(err);
      loading = false;
    } finally {
      autoChecking = false;
    }
  }

  async function openAccess() {
    try {
      await invoke("open_full_disk_access");
    } catch (err) {
      if (loadError) {
        loadError = {
          ...loadError,
          detail: typeof err === "string" ? err : "Open System Settings → Privacy & Security → Full Disk Access yourself.",
        };
      }
    }
  }

  onMount(() => {
    try {
      const saved = localStorage.getItem("sundial.theme");
      if (saved === "night" || saved === "daylight") applyTheme(saved);
    } catch {
      // First launch: keep the default Night theme.
    }
    void runLoad("initial");
    const clockTimer = window.setInterval(() => {
      clockMs = Date.now();
      if (snapshot) void runLoad("refresh");
    }, 30_000);
    const permissionTimer = window.setInterval(() => {
      if (loadError && snapshot === null) void autoRecheck();
    }, 2_500);
    return () => {
      window.clearInterval(clockTimer);
      window.clearInterval(permissionTimer);
    };
  });

  function stepDay(delta: number) {
    const next = addDaysKey(selectedKey, delta);
    if (next > todayKey) return;
    selectedKey = next;
    view = "day";
  }

  function goToday() {
    selectedKey = todayKey;
    view = "day";
  }

  function goView(next: AppView) {
    if (next === "day") {
      selectedKey = todayKey;
      view = "day";
    } else if (next === "rhythm") {
      if (view !== "rhythm") weekStart = startOfWeekKey(selectedKey <= todayKey ? selectedKey : todayKey);
      view = "rhythm";
    } else {
      view = "insights";
    }
  }

  function stepWeek(delta: number) {
    const next = addDaysKey(weekStart, 7 * delta);
    if (next > startOfWeekKey(todayKey)) return;
    weekStart = next;
  }

  function goThisWeek() {
    weekStart = startOfWeekKey(todayKey);
  }

  function openDay(key: string) {
    selectedKey = key;
    view = "day";
  }

  function handleKeydown(event: KeyboardEvent) {
    if (!snapshot || !model) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target && typeof target.closest === "function" && target.closest("input, textarea, select, [contenteditable='true']")) {
      return;
    }
    const key = event.key;
    if (focusMode) {
      if (key === "Escape" || key === "f" || key === "F") {
        event.preventDefault();
        focusMode = false;
      }
      return;
    }
    if (key === "f" || key === "F") {
      if (view === "day") {
        event.preventDefault();
        focusMode = true;
      }
      return;
    }
    if (key === "1") {
      goToday();
      return;
    }
    if (key === "2") {
      goView("rhythm");
      return;
    }
    if (key === "3") {
      goView("insights");
      return;
    }
    if (key === "r" || key === "R") {
      void runLoad("refresh");
      return;
    }
    if (key === "t" || key === "T") {
      if (view === "day") goToday();
      else if (view === "rhythm") goThisWeek();
      return;
    }
    if (key === "ArrowLeft") {
      event.preventDefault();
      if (view === "day") stepDay(-1);
      else if (view === "rhythm") stepWeek(-1);
    } else if (key === "ArrowRight") {
      event.preventDefault();
      if (view === "day") stepDay(1);
      else if (view === "rhythm") stepWeek(1);
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} />
<div class="drag-bar" data-tauri-drag-region></div>

{#if loadError && !snapshot}
  <PermissionView
    error={loadError}
    {checking}
    {theme}
    onretry={() => runLoad("check")}
    onopen={openAccess}
    ontoggletheme={applyTheme}
  />
{:else if loading && !snapshot}
  <div class="splash" aria-label="Opening Sundial">
    <Mark size={38} />
    <div class="splash-name">Sundial</div>
    <div class="splash-sub">Reading your day…</div>
  </div>
{:else if model && snapshot && focusDay}
  <div class="app-root">
    <Sidebar
      {model}
      {todayKey}
      {selectedKey}
      {view}
      {theme}
      {refreshing}
      {lastUpdated}
      refreshFailed={refreshFailed}
      onselectdate={openDay}
      onview={goView}
      ontoggletheme={applyTheme}
      onrefresh={() => runLoad("refresh")}
    />
    <div class="stage">
      {#if view === "day"}
        {#key selectedKey}
          <DayView
            {model}
            day={getDayStats(model, selectedKey)}
            {todayKey}
            {clockMs}
            {live}
            onprev={() => stepDay(-1)}
            onnext={() => stepDay(1)}
            ontoday={goToday}
            onfocus={() => (focusMode = true)}
          />
        {/key}
      {:else if view === "rhythm"}
        <RhythmView
          {model}
          {weekStart}
          {todayKey}
          onprevweek={() => stepWeek(-1)}
          onnextweek={() => stepWeek(1)}
          onthisweek={goThisWeek}
          onselectday={openDay}
        />
      {:else}
        <InsightsView {model} {todayKey} onselectday={openDay} />
      {/if}
    </div>
  </div>
  {#if focusMode}
    <FocusView day={focusDay} {todayKey} {clockMs} onclose={() => (focusMode = false)} />
  {/if}
{/if}

<style>
  .app-root {
    display: flex;
    width: 100%;
    height: 100%;
    min-width: 0;
    background: var(--ns-canvas);
    overflow: hidden;
  }

  .stage {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    height: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--inspector-w);
  }

  .splash {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    background: var(--ns-canvas);
  }

  .splash-name {
    margin-top: 2px;
    font-size: 19px;
    line-height: 24px;
    font-weight: 600;
    letter-spacing: -0.4px;
    color: var(--ns-text);
  }

  .splash-sub {
    font-size: 12px;
    color: var(--ns-text-tertiary);
  }
</style>
