# Insights — What the Data Says About LILA Black

Three findings from the full 5-day telemetry (796 matches, 89,104 events, 339 players), explored with the Player Journey Visualization tool. Each insight follows the same format: **what caught my eye → the evidence → what's actionable (and which metrics it moves) → why a level designer should care**.

---

## Insight 1 — Matches are effectively *solo-PvE*, not populated battle royales

**What caught my eye**
Opening random matches, I almost never saw a second human path — and most maps had no bot paths at all. The game is described as a mixed-lobby extraction shooter, but the journeys don't look like that.

**The evidence**
- **779 / 796 matches (97.9%) contain exactly 1 human.** 16 have 0 humans, 1 has 2. No match has 3+ humans.
- **744 / 796 matches (93.5%) contain zero bots.** When bots appear (52 matches) counts are 4–15.
- Human-v-human combat is essentially absent: across all 89k events there are **3 `Kill` + 3 `Killed` events total**, vs **2,415 `BotKill`** and 700 `BotKilled`.
- Combat is light even then: mean **3.04 kills/match** (median 2); **191 matches have zero kills**.

**Actionable? Yes.**
- **Metrics that will move:** *time-in-lobby / fill rate*, *PvP encounters per match*, *kills per player*, *bot kill participation*.
- **Actionable items:** (1) audit matchmaking/fill logic — 93% empty lobbies is either a bug or a design choice; (2) if populated lobbies are intended, tune bot fill density and report fill-rate KPIs; (3) if solo is intended, design map objectives/loot pressure for a lone agent and stop balancing around PvP.

**Why a level designer should care**
Your maps are currently experienced almost exclusively as **single-player looting** — that's the real context for movement, cover, and pacing decisions. Designing "contested POI" or PvP lanes is irrelevant if no one else is ever in the match; sizing objectives and loot for one agent is what actually matters.

---

## Insight 2 — Grand Rift is nearly invisible to players

**What caught my eye**
Clicking the three map cards, the match counts barely budged for one of them — the distribution isn't just skewed, it's lopsided enough to be a design blind spot.

**The evidence**
| Map | Matches | Share |
|-----|--------:|------:|
| Ambrose Valley | 566 | 71.1% |
| Lockdown | 171 | 21.5% |
| Grand Rift | 59 | **7.4%** |

Grand Rift is **~1 in 13 matches** — Lockdown (the "small/close-quarters" map) gets 3× more play than Grand Rift.

**Actionable? Yes.**
- **Metrics that will move:** *match share by map*, *queue select rate*, *Grand Rift-specific funnel* (enter → extract), *map-exposure per player*.
- **Actionable items:** (1) check queue weighting / rotation — Grand Rift may be shadow-selected or weighted wrong; (2) if the skew is intentional, decide whether 7% exposure is the goal, otherwise promote it in the rotation; (3) use the tool's Grand Rift view to audit whether it's *chosen but abandoned* (low entry → high churn) or simply *never offered*.

**Why a level designer should care**
Level design work on Grand Rift is wasted if the map is never reached. A map that only 7% of matches touch can't validate its layout, spawns, or POIs — either reweight it to gather data, or stop investing until its audience grows.

---

## Insight 3 — The storm is a paper tiger

**What caught my eye**
The dataset README pitches the storm as the pressure system that forces players to extract before being consumed. The Storm heatmap and storm markers barely had anything to show — 39 data points across five days.

**The evidence**
- `KilledByStorm` appears **39 times across 796 matches (0.04% of all events)** — all on human files, bots never record storm deaths.
- That's **~1 storm death per 20 matches**, vs mean 3.04 combat kills/match.
- Median match duration ≈ 6.4 min — if matches routinely end before the storm closes, the mechanic never bites.

**Actionable? Yes.**
- **Metrics that will move:** *storm deaths per match*, *time-to-storm-arrival vs match end*, *extraction success rate*, *near-storm-recovery count* (new telemetry).
- **Actionable items:** (1) compare storm timing against actual match durations — is the storm arriving after matches are already over? (2) tune storm onset/velocity/damage so it forces movement in the mid-game; (3) add telemetry for near-misses (taking storm damage but surviving) so pressure is measurable even without deaths; (4) fix bots emitting no storm event so bot pressure is captured too.

**Why a level designer should care**
A "pressure" mechanic that never kills or meaningfully displaces players is a **missing tool in your pacing kit**. You control when and how fast the storm closes — this data says you have headroom to make it an actual constraint that shapes rotation and extraction decisions.

---

*All figures computed from `app/public/data/{matches,events}.json` via the tool + a small Python check. Note the timestamp quirk (values are seconds, not ms) documented in `ARCHITECTURE.md § 6`.*