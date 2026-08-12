# Architecture

A high-level walkthrough of the Player Journey Visualization tool: why static React, how data flows from raw parquet to canvas, and the assumptions we made about a dataset with a few surprises.

## 1. Stack & why

| Layer | Choice | Reason |
|-------|--------|--------|
| Frontend | **React 18 + Vite + TypeScript** | Familiar, type-safe, fast dev/build; Vite gives a clean single-page static bundle. |
| Rendering | **Canvas 2D** (raw `getImageData`) | ~89k events and per-frame paths/heatmaps render fluidly without a heavier lib; pan/zoom is trivial. |
| Backend | **None — static hosting** | The entire processed dataset is `matches.json` (164 KB) + `events.json` (4.4 MB) fetched once client-side. No server, no auth, trivial to deploy anywhere. |
| Pipeline | **Python + PyArrow + Pillow** | Source is Parquet; PyArrow is the natural reader; Pillow builds normalised minimaps. |

Rendering and deployment simplicity drove every choice. The app is a static `dist/` folder.

## 2. Data flow

```
player_data/*.nakama-0 (Parquet, 1,243 files, 89,104 rows)
        │
        ▼  scripts/build_data.py  (PyArrow + Pillow)
app/public/data/
   ├── matches.json    — one object per match: id, map, day, {players:[{u,b}]}, dur, hu, bo
   ├── events.json     — parallel arrays: n[], e[] (code), t[] (sec), u[] (player idx), x[], z[]
   └── minimaps/*.png  — one 1024×1024 RGBA minimap per map
        │
        ▼  browser (fetch once, buildDataset)
   Sidebar / MapCanvas / Timeline / Legend
```

**Why parallel arrays for events?** Objects would balloon to ~10 MB. As flat columnar arrays with per-match offsets (`n[]` = event count per match), a match's events are an O(1) slice, the file stays 4.4 MB, and JS stays fast.

## 3. Event model

`event` arrives as UTF-8 bytes decodable to one of 8 codes:

| code | meaning |
|------|---------|
| 0/1 | Position / BotPosition |
| 2/3 | Kill / Killed (human–human) |
| 4/5 | BotKill / BotKilled (human↔bot) |
| 6 | KilledByStorm |
| 7 | Loot |

Each event is tagged with `u` = the **player index** into that match's roster (`matches.json.p`), so a match's journey = the set of `Position` events grouped by `u`. Humans have UUID ids, bots numeric ids — detected from the filename/`user_id`.

## 4. World → minimap coordinate mapping

Minimaps are normalised to **1024×1024** by the pipeline. Each map defines `originX`, `originZ`, `scale` (from the dataset README):

| Map | originX | originZ | scale |
|-----|---------|---------|-------|
| AmbroseValley | -370 | -473 | 900 |
| GrandRift | -290 | -290 | 581 |
| Lockdown | -500 | -500 | 1000 |

Then (see `app/src/lib/maps.ts`):

```
u = (x - originX) / scale          // 0..1 in world space
v = (z - originZ) / scale
pixel_x = u * 1024
pixel_y = (1 - v) * 1024 * ...     // Y flipped: image origin is top-left
```

The minimap is drawn at a canvas `fit × zoom` scale and panned/zoomed in screen space, so all world→screen math goes through one `proj(x, z)` helper. The `y` column is elevation only and is ignored for 2D plotting.

## 5. Rendering pipeline (`MapCanvas.tsx`)

Per animation frame (`requestAnimationFrame`):

1. Draw minimap (fit+zoom, with border), then optional heat overlay.
2. For each visible player: faint **ghost trail** (full path, alpha ~0.4) + **active path** only up to the current `curTime`, then a **current-position dot**.
3. Draw **event markers** with `t ≤ curTime` (skull / cross / bolt / diamond), keeping their screen positions for hover tooltips.
4. Optional name labels.

`curTime` is driven by the timeline: playback advances it in the rAF loop and reports back to React every ~100 ms; scrubbing/seeking writes it directly. Time sync is deliberately one-way (App owns `time`, canvas owns the loop) to avoid feedback jitter. Caches keep per-frame allocations low.

### Heatmap (`lib/heatmap.ts`)
Density grid (220²) in UV space: each qualifying event splats a small radial weight, then a cheap 3×3 box blur reads as readable "zones". Computed per key (`type|map|matchSet`) and memoised; rendered as an RGBA overlay at controlled opacity. Heat covers all filtered matches in overview, or a single match when one is open.

## 6. Assumptions & known quirks (important)

1. **Timestamps are SECONDS, not milliseconds.** The Parquet column is typed `timestamp(ms)`, and the README says milliseconds. But raw int64 deltas between a match's first and last event span **seconds-to-minutes** (median match duration ≈ 382 s ≈ 6.4 min). Interpreting them as ms yields ~4-day matches and ~2,000 units/s movement — impossible. **The pipeline treats the underlying int64 as match-relative seconds** (`t = raw - matchStart`). This is the single most important data assumption in the project.
2. **Roster is per-match, deduced from files** sharing a `match_id`. A "match" is 1 human (779×) or occasionally 0–2; bots are often absent (744 matches with 0 bots). See `INSIGHTS.md`.
3. **Bot detection** = `user_id` is numeric (not UUID). The `event` names (e.g. `Position` vs `BotPosition`) are the game's primary signal but had a small number of cross-attributed rows in the data, so the pipeline keys player type by the filename `user_id`, not the event name.
4. **`ts` ordering:** 1,240 of 1,243 files were already monotonic; the remaining 3 are sorted defensively in the pipeline.
5. **Minimap sizes:** source PNGs are 4320 / 2160 / 9000 px (README says 1024). The pipeline downscales to 1024² and stores a `MapConfig.image` path per map.
6. **Static data:** because everything ships as static JSON, dataset size (4.4 MB events) is the deployment trade-off; acceptable for an internal tool, and trivially replaceable at build time.

## 7. Trade-offs (honest)

- **Heat on all matches uses Position (all players)** → can be heavy on memory; mitigated by a static grid and memoisation, and by computing on the already-filtered match set.
- **Zoom-out density** can feel sparse for tiny maps (GrandRift) since pixel-scale is fixed per minimap; pan/zoom compensates.
- **No backend** means no live querying; analysts edit `build_data.py` + re-run `npm run data` to change what's shipped, then redeploy.