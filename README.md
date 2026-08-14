# LILA Black — Player Journey Visualization

An interactive, browser-based tool for exploring **5 days of production gameplay telemetry** from *LILA BLACK*, an extraction-shooter / battle-royale game. It turns 1,243 raw parquet files (~89k events, 796 matches, 339 players) into a minimap-first explorer for the Level Design team.

📊 **Live app:** `http://localhost:4173` (after `npm run preview`)

---

## What it does

Pick any of the three maps and a match, then watch every player's journey unfold:

- **Human-vs-bot by color** — humans render as bright colored paths + named dots; bots render as a uniform grey so the solo-vs-AI structure of each lobby is obvious at a glance.
- **Event markers** on the map — kills (human kill = red, bot kill = orange), deaths (human = pink, bot = purple), storm deaths (teal) and loot pickups (gold), only shown up to the current timeline position.
- **Timeline playback** — play/pause, 1×–8× speed, drag or arrow-scrub, with combat tick-marks under the scrubber. A match opens at its finale so you see the complete journey immediately; press ▶ to replay from the start.
- **Dynamic heatmaps** — Traffic, Kills, Deaths, Loot, Storm density over the *whole filtered dataset* (overview) or a *single match* (when one is open), with adjustable opacity, computed live in the browser.
- **Filtering** — map cards, per-day toggle chips (Feb 10–14), and a fuzzy match-ID search; the roster shows each player's K / D / L.

---

## Quick start

Prerequisites: **Node 18+**, **Python 3.9+** (with `pyarrow`), the source `player_data/` folder.

```bash
cd app
npm install
```

### Regenerate the processed JSON + minimaps (optional — generator locates `player_data/` relative to the repo)

```bash
npm run data        # runs scripts/build_data.py → app/public/data/{matches.json, events.json, minimaps/}
```

### Run locally

```bash
npm run dev          # Vite dev server
npm run build        # type-check + production build → app/dist
npm run preview      # serve the production build (http://localhost:4173)
```

### Environment variables

None are required. The app is a static client; data paths are fixed (`data/matches.json`, `data/events.json`) and the pipeline reads `player_data/` relative to the repo root. Optional knobs if you build on top:

| Variable | Effect |
|----------|--------|
| `VITE_DATA_BASE` | (unused today) future-proof hook to point `fetch("data/...")` at a CDN path |

---

## How to host (static)

The app is a pure static SPA — no backend, no build-time server. Upload **`app/dist/`** (or point any static host at it) and it works. For Vercel:

```bash
npm i -g vercel
cd app && vercel          # framework preset = Vite; output dir = dist
```

Deployed URL is shown on the console (Vercel) once linked.

---

## Repository layout

```
lila-player-viz/
├── scripts/
│   └── build_data.py       # PyArrow + Pillow → compact JSON + 1024px minimaps
├── app/                    # React + Vite + TypeScript frontend
│   ├── public/data/        # GENERATED: matches.json, events.json, minimaps/*.png
│   └── src/
│       ├── App.tsx                  # state, filters, global stats
│       ├── components/              # Sidebar, MapCanvas, Timeline, Legend
│       └── lib/                     # maps.ts, data.ts, heatmap.ts, types.ts
├── player_data/            # raw source parquet (not committed to git)
├── README.md
├── ARCHITECTURE.md         # stack, data model, coordinate mapping, assumptions
└── INSIGHTS.md             # evidence-backed gameplay findings
```

---

## Documentation

- **`ARCHITECTURE.md`** — how the pipeline and frontend are wired, the data format, the world→minimap coordinate mapping, and the tricky data assumptions (notably timestamp units).
- **`INSIGHTS.md`** — three data-backed findings for the level-design team, each with the metric and a recommended action.

---

## Notes / curately-known quirks

- See **ARCHITECTURE.md § Assumptions** before extending the pipeline — the raw `ts` values don't match the README's "milliseconds" description, and the collision / keyboard quirk are documented there.
- `player_data/` and generated `dist/` are git-ignored to keep the repo small.