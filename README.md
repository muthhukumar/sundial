# Sundial

**See the shape of your day.**

Sundial is a local-first macOS Screen Time observatory. It reads the Screen Time ledger that macOS already keeps on this Mac (`~/Library/Application Support/Knowledge/knowledgeC.db`) and turns it into a living 24-hour dial, a chronological day ledger, a weekly rhythm and calm long-view insights.

There is no account, no network call and no upload. Screen Time data never leaves the Mac.

## What it does

- **Day Dial** — the day as a 24-hour instrument. The top five apps get lanes; every stretch is an arc. A gold hand tracks the current time. Hover any arc or ledger row to read it; click to pin it and inspect the app.
- **Now** — the latest Screen Time row tells you what is in front right now (or when the screen went quiet).
- **Signals** — factual, non-judgemental notes: peak hour, pace against yesterday by the same clock time (or the recent same weekday), session rhythm and night hours.
- **Rhythm** — seven-day stacked bars, daily average over elapsed days, switch count and a 7 × 24 heat grid. Hover an hour for its app mix, hover a day bar for a preview dial, click through to the day.
- **Insights** — 7 days, 4 weeks or all recorded time: totals, hours-of-the-day chart, pulse calendar, weekday averages, longest stretches, generated patterns and an app atlas with per-app detail.
- **Focus view** — press `F` on any day for a full-window, gallery-scale dial and summary.
- **Night and Daylight** — true-black gold theme and a real light second mode. The preference is remembered.

## Data source

Sundial reads only `/app/usage` rows from macOS's `knowledgeC.db` (start, end, bundle identifier). It drops empty events, splits events at local midnight, merges overlapping slices of the same app, keeps quiet gaps of two minutes or less inside a same-app stretch without counting the gap, and treats other apps' slices as real switches. Timestamps are converted from the Apple reference epoch (2001-01-01) to Unix milliseconds.

Screen Time is what macOS records. Sundial does not record keystrokes, window titles, URLs or content, and does not write to the ledger.

### Full Disk Access

macOS protects `knowledgeC.db` with Full Disk Access. On first launch Sundial shows a guided permission screen: open System Settings, turn on Sundial under **Privacy & Security → Full Disk Access**, and come back. Sundial rechecks on its own and opens the day as soon as access is granted.

## Architecture

- `src-tauri/` — Tauri 2 / Rust backend. `load_usage` opens `knowledgeC.db` read-only with `rusqlite`, converts the rows and returns them; `open_full_disk_access` opens the right System Settings pane.
- `src/lib/analytics.ts` — pure TypeScript statistics model: local-day slicing, union/merge, sessions, switches, hourly bins, weekly comparisons, rolling periods and per-app aggregates.
- `src/lib/signals.ts` — deterministic wording for daily and period observations.
- `src/lib/apps.ts` + `src/assets/apps/` — app names, stable colors and real icons extracted from installed apps by `scripts/extract-app-icons.swift`. Uninstalled apps fall back to a colored monogram.
- `src/components/` — Svelte 5 runes UI: `DayDial`, `DayView`, `AppDetail`, `RhythmView`, `InsightsView`, `FocusView`, `PermissionView`, `Sidebar`.
- `src/tokens.css` — canonical Northstar tokens; `design/README.md` records design decisions.

## Develop

```bash
npm install
npm run tauri dev       # first Rust compile takes a few minutes
npm run check           # svelte-check
npm test                # analytics + wording tests
npm run build           # type-check + production frontend build
cargo test --manifest-path src-tauri/Cargo.toml
./scripts/install-macos.sh   # release .app, signed with "Local Code Signing", into /Applications
```

The release app uses bundle id `dev.muthukumar.sundial`. Signing every build with the shared **Local Code Signing** certificate keeps the Full Disk Access grant valid across rebuilds. The app never downloads code or updates itself.

### Optional environment override

For local development, `SUNDIAL_KNOWLEDGE_DB=/path/to/knowledgeC.db` makes the backend read a different ledger file. Normal launches always use the system Screen Time ledger.

## Keys

| Key | Action |
|---|---|
| `1` / `2` / `3` | Today, Rhythm, Insights |
| `←` / `→` | Previous / next day or week |
| `T` | Back to today / this week |
| `F` | Focus view on the current day |
| `R` | Refresh from Screen Time |
| `Esc` | Leave app detail or focus view |

## Checks

- `npm run check` and `npm run build` pass.
- 31 Vitest tests cover date formatting, local-midnight splitting, merge rules, switch rates, live state, hour breakdowns, time-of-day pacing, weekday baselines, weekly/period comparisons and observation wording.
- 3 Rust unit tests cover Apple-epoch conversion, missing database handling and reading/filtering usage rows from the real ledger.
- Installed to `/Applications/Sundial.app`, signed with **Local Code Signing** (bundle id `dev.muthukumar.sundial`, 6.3 MB), reading real Screen Time data.
- Visually verified on the release build in Night and Daylight: Day dial (hover, pin, app detail), Rhythm (day preview, hour preview), Insights (period switch, app atlas), Focus view, and the permission screen (denied → recheck → loads) at both 1440×920 and the 1040×700 minimum size.
