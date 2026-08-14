# Architecture (one page)

## What & why

| Layer | Choice | Why |
|-------|--------|-----|
| Frontend | React 18 + Vite + TypeScript | Type-safe, fast, produces a static SPA |
| Rendering | Canvas 2D | ~89k events & heatmaps animate smoothly; trivial pan/zoom |
| Backend | **None** | Full dataset = `matches.json` (164 KB) + `events.json` (4.4 MB), fetched once; static hosting only |
| Pipeline | Python + PyArrow + Pillow | Source is Parquet; PyArrow reads it natively; Pillow builds 1024px minimaps |

No backend means trivial hosting and zero moving parts — the whole app is a `dist/` folder.

## Data flow

```
1,243 *.nakama-0 Parquet (89,104 rows)
   │  scripts/build_data.py
   ▼
app/public/data/  matches.json + events.json (parallel arrays) + minimaps/*.png
   │  browser: fetch once → buildDataset()
   ▼
Sidebar (filters/roster) · MapCanvas (render + heat) · Timeline (playback)
```

Events are stored as **parallel arrays** (`n[]` counts, `e[]` codes, `t[]` secs, `u[]` player index, `x[] z[]` coords) with per-match offsets — an O(1) slice per match, ~4.4 MB instead of ~10 MB as objects. `event` is decoded from bytes to an 8-value code (Position/BotPosition, Kill/Killed, BotKill/BotKilled, KilledByStorm, Loot).

## Coordinate mapping (the tricky part)

Dataset README gives per-map `originX, originZ, scale` and says minimaps are 1024²:

| Map | originX | originZ | scale |
|-----|---------|---------|-------|
| AmbroseValley | -370 | -473 | 900 |
| GrandRift | -290 | -290 | 581 |
| Lockdown | -500 | -500 | 1000 |

```js
u = (x - originX) / scale          // world → 0..1
v = (z - originZ) / scale
px = u * 1024                       // ×fit×zoom for screen
py = (1 - v) * 1024                 // Y flipped: image origin is top-left
```

All world→screen math funnels through one `proj(x, z)` in `lib/maps.ts`; minimap drawn at `fit × zoom`, pan/zoom in screen space. `y` (elevation) is ignored for 2D plotting. **Caveat:** source PNGs are actually 4320/2160/9000 px — the pipeline normalizes all to 1024².

## Assumptions where data was ambiguous

1. **`ts` is seconds, not ms** — column is typed `timestamp(ms)` and README says ms, but raw deltas span seconds-to-minutes (median match ≈ 382 s). As ms that implies ~4-day matches and ~2,000 units/s movement — impossible. **Treated as match-relative seconds** (`t = raw − matchStart`). Biggest assumption in the project.
2. **Bot detection = numeric `user_id`** (UUID ⇒ human). The `Position` vs `BotPosition` event names had a few cross-attributed rows, so type comes from the filename, not the event name.
3. **Roster per match is reconstructed** by grouping files sharing a `match_id`; matches are ~always 1 human + variable bots.
4. **Timestamp order:** 1,240/1,243 files already monotonic; remaining 3 sorted defensively in the pipeline.

## Trade-offs

| Considered | Decided | Why |
|------------|---------|-----|
| Object JSON events | Parallel arrays | 4.4 MB vs ~10 MB; O(1) match slicing |
| SVG / WebGL rendering | Canvas 2D | Fast enough, simplest to build/debug |
| Server-side query API | Static JSON | No infra; analysts re-run `npm run data` to ship new data |
| Backend heatmap | Client-side splat+blur, 220² grid, memoized | Interactive opacity + instant switching; per-type normalization (95th %ile) so sparse types (storm) stay visible |
| Ship raw parquet in git | Git-ignore it; commit generated JSON | Repo stays ~7 MB; regenerate via `npm run data` |
