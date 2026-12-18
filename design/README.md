# Sundial design

- **Language:** Northstar (task/planner/tracker family), copied from `~/workspace/kit/design-language/northstar`.
- **Palette:** Northstar gold over the monochrome Geist palette — `data-theme="night"` (true black, star gold) and `data-theme="daylight"`. Gold is doing real work: it always means *now* (the live hand on the 24-hour dial, the live dot, today in the calendar).
- **Tokens:** `src/tokens.css` is the canonical Northstar token file. `src/app.css` imports it and adds fonts, base styles and shared layout utilities. App-level styles use tokens only.
- **Accent:** `--ns-accent` (#f2c14e) is reserved for the now hand, live markers, today's date marks and the one primary action on the permission screen. It is never an app color.
- **Data color:** app lanes use the Northstar project palette (sky, coral, sage, lilac, mint, rose, sand, slate). The top five apps keep curated, stable colors; everything else folds into a neutral "Other" lane. Charts use sky for the peak bar and monochrome ink for density.
- **Type:** bundled Geist and Geist Mono (OFL). Compact Mac scale with a few display moments: the day total, the week total and the Focus view.
- **Mark:** stylised 24-hour dial with a gold arc and a live hand (`src-tauri/icons/source.svg`, `src/components/Mark.svelte`).
- **Signature:** the **Day Dial** — five app lanes on a 24-hour instrument ring, gold hand for the current time, hover/click to dim the rest and read the exact stretch. The same dial returns as a day preview in Rhythm and at full scale in Focus view.
- **Tone:** plain, second person, no guilt. Days are *lighter* or *fuller*; quiet days are quiet, not failed.

## Layout

- 232 px sidebar: brand, Today / Rhythm / Insights, a month calendar with activity dots, theme switch and Screen Time status.
- Flexible centre: Day (dial + facts + chronological ledger), Rhythm (week totals, stacked day bars, 7×24 heat grid), Insights (hero strip, hours chart, pulse calendar, weekday shape, longest stretches).
- 304–380 px context inspector: Now card, app ranking, signals, week glances and hover previews, or focused app detail.
- Focus view covers the window for a gallery-scale reading of one day. Keys: `1` `2` `3` views, `←` `→` days/weeks, `T` today/this week, `F` focus, `R` refresh, `Esc` back.
