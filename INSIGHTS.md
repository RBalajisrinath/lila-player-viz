# Insights

Three evidence-backed findings for the LILA Black level-design team, derived from the full 5-day telemetry (796 matches, 89,104 events, 339 players). Each finding lists the metric, why it matters, and a suggested action.

---

## 1. The game is overwhelmingly **solo-vs-empty-lobby PvE**, not a populated battle royale

**Evidence**

- **779 of 796 matches (97.9%) contain exactly 1 human player.** 16 have 0 humans, 1 has 2. There is no match with 3+ humans.
- **744 of 796 matches (93.5%) contain zero bots.** When bots do appear (52 matches) counts are 4–15.
- Human-v-human combat is effectively nonexistent: across all 89k events there are **3 `Kill` and 3 `Killed` events total**, versus **2,415 `BotKill`** (human kills a bot) and 700 `BotKilled`.
- Per-match combat is light: mean **3.04 kills/match** (median 2), and **191 matches have zero kills** at all. Mean loot is 16.2 pickups/match.

**Why it matters** — "Battle-royale / extraction with mixed lobbies" is the product promise, but telemetry shows nearly every journey is a lone human wandering a bot-less map. Either matchmaking rarely produces populated lobbies, or player-versus-player encounters are so rare they barely register in the data. Player journeys (and level-design learnings about engagement) are mostly about PvE looting, not firefights.

**Suggested action** — Decide what the data *should* show. If populated lobbies are expected, check matchmaking/fill telemetry. If solo play is intended, design objectives/loot pressure around single-agent journeys; either way, tune bot density — 93% empty lobbies makes bot tuning the highest-leverage lever available.

---

## 2. **Grand Rift is nearly invisible** to players — map usage is heavily skewed

**Evidence**

| Map | Matches | Share |
|-----|--------:|------:|
| Ambrose Valley | 566 | 71.1% |
| Lockdown | 171 | 21.5% |
| Grand Rift | 59 | 7.4% |

Grand Rift accounts for **~1 in 13 matches**. Ambrose Valley (the README's "primary" map) dominates; Lockdown (the "small/close-quarters" map) sees 3× more play than Grand Rift.

**Why it matters** — If Grand Rift is a *secondary* map, it's still drastically under-exposed for a map in rotation; players who spend 93% of their time in one map get a repetitive experience, and any Grand Rift-specific content (objectives, loot pools, event zones) is effectively invisible in real play.

**Suggested action** — Review Grand Rift's queue weight/findability; verify it isn't shadow-dropped behind a menu or matchmaking weight bug. Also consider whether the skew is intentional (Ambrose = brand map) and, if so, use the visualizer's map-switch to audit why Lockdown outplays Grand Rift.

---

## 3. The **storm is a paper tiger** — almost nobody dies to it, despite being a core mechanic

**Evidence**

- `KilledByStorm` appears **39 times across 796 matches** — 0.04% of all events, and all on human files (bots never record storm deaths).
- That's roughly **1 storm death per 20 matches**, vs a mean 3.04 combat kills per match.
- The README pitches the storm as the pressure system that "pushes players to move and extract before being consumed"; a one-directional storm should eventually engulf parts of the map.

**Why it matters** — A pressure mechanic that never kills or forces meaningful movement is effectively absent from the player experience. Either the storm is tuned too weak/slow, players extract before it matters, or storm deaths are systematically under-reported (only `KilledByStorm` code; bots emit no storm event).

**Suggested action** — Cross-check storm timing vs. actual match durations (median ≈ 6.4 min): are matches ending before the storm closes? Use the **Storm heatmap** and storm-death markers in this tool to see *where* pressure happens and whether storm deaths cluster on any map. Then tune storm onset/velocity or add a telemetry event for near-misses/extractions.

---

*Figures computed from `app/public/data/{matches,events}.json`. Note the dataset's timestamp quirk — see `ARCHITECTURE.md § 6`.*