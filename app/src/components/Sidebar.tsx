import { useEffect, useMemo, useRef } from "react";
import type { Dataset, ViewOptions } from "../lib/types";
import { EVT } from "../lib/types";
import type { MapConfig } from "../lib/maps";
import { MAPS } from "../lib/maps";
import { DAY_LABEL, DAY_ORDER, fmtTime, humanColor, BOT_COLOR } from "../lib/data";
import { HEAT_TYPES, HEAT_META } from "../lib/heatmap";
import type { Summary } from "../App";

interface Props {
  ds: Dataset;
  mapId: string;
  days: Set<string>;
  toggleDay: (d: string) => void;
  matches: { m: Dataset["matches"][number]; i: number }[];
  summaries: Summary[];
  matchIdx: number | null;
  selectMatch: (i: number | null) => void;
  focusPlayer: number | null;
  setFocusPlayer: (i: number | null) => void;
  search: string;
  setSearch: (s: string) => void;
  view: ViewOptions;
  setView: (p: Partial<ViewOptions>) => void;
  onMap: (id: string) => void;
  heat: ViewOptions["heat"];
  setHeat: (h: ViewOptions["heat"]) => void;
  heatOpacity: number;
  setHeatOpacity: (n: number) => void;
}

const dayChip = (d: string) => DAY_LABEL[d] ?? d;

export function Sidebar(props: Props) {
  const { ds, matchIdx, summaries } = props;
  const selMatch = matchIdx != null ? ds.matches[matchIdx] : null;

  // per-player tallies for the roster
  const rosterStats = useMemo(() => {
    if (selMatch == null || matchIdx == null) return null;
    const tally: { kills: number; deaths: number; loot: number; storm: number }[] = selMatch.p.map(
      () => ({ kills: 0, deaths: 0, loot: 0, storm: 0 })
    );
    const ev = ds.events;
    const start = ds.offs[matchIdx];
    const end = start + ev.n[matchIdx];
    for (let i = start; i < end; i++) {
      const e = ev.e[i];
      const vi = ev.u[i];
      if (e === EVT.Kill || e === EVT.BotKill) tally[vi].kills++;
      else if (e === EVT.Killed || e === EVT.BotKilled) tally[vi].deaths++;
      else if (e === EVT.KilledByStorm) {
        tally[vi].deaths++;
        tally[vi].storm++;
      } else if (e === EVT.Loot) tally[vi].loot++;
    }
    return tally;
  }, [ds, selMatch, matchIdx]);

  const listRef = useRef<HTMLDivElement>(null);  useEffect(() => {
    const el = listRef.current;
    if (!el || matchIdx == null) return;
    const row = el.querySelector<HTMLElement>(`[data-mi="${matchIdx}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [matchIdx]);

  return (
    <aside className="sidebar">
      <section className="panel">
        <h3>Map</h3>
        <div className="map-cards">
          {MAPS.map((m) => (
            <MapCard
              key={m.id}
              m={m}
              active={m.id === props.mapId}
              onClick={() => props.onMap(m.id)}
              count={ds.matches.filter((x) => x.map === m.id).length}
            />
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>Days</h3>
        <div className="day-chips">
          {DAY_ORDER.map((d) => (
            <button
              key={d}
              className={`chip ${props.days.has(d) ? "on" : ""}`}
              onClick={() => props.toggleDay(d)}
            >
              {dayChip(d)}
            </button>
          ))}
        </div>
      </section>

      <section className="panel panel-grow">
        <h3>
          Matches{" "}
          <span className="muted">
            {props.matches.length} · {props.mapId}
          </span>
        </h3>
        <input
          className="search"
          placeholder="search match id…"
          value={props.search}
          onChange={(e) => props.setSearch(e.target.value)}
        />
        <div className="match-list" ref={listRef}>
          {props.matches.length === 0 && <div className="empty">No matches for this filter</div>}
          {props.matches.map(({ m, i }) => {
            const s = summaries[i];
            const active = i === matchIdx;
            return (
              <button
                key={m.id}
                data-mi={i}
                className={`match-row ${active ? "active" : ""}`}
                onClick={() => props.selectMatch(active ? null : i)}
              >
                <span className="mr-id">{m.id.slice(0, 8)}</span>
                <span className="mr-meta">
                  <span className="mr-h">{m.hu}h</span>
                  <span className="mr-b">{m.bo}b</span>
                  <span className="mr-dur">{fmtTime(m.dur)}</span>
                </span>
                <span className="mr-extra">
                  <span className="mr-kills">{s.kills}</span>
                  <span className="mr-deaths">{s.deaths}</span>
                  <span className="mr-loot">{s.loot}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {selMatch && rosterStats && (
        <section className="panel">
          <h3>
            Players{" "}
            <span className="muted">
              {selMatch.hu} human · {selMatch.bo} bot
            </span>
          </h3>
          <div className="roster">
            {selMatch.p.map((p, vi) => {
              const t = rosterStats[vi];
              const active = props.focusPlayer === vi;
              return (
                <button
                  key={p.u}
                  className={`roster-row ${active ? "active" : ""}`}
                  onClick={() => props.setFocusPlayer(active ? null : vi)}
                >
                  <span
                    className="swatch"
                    style={{ background: p.b ? BOT_COLOR : humanColor(p.u, vi) }}
                  />
                  <span className="rr-name">{p.b ? `Bot ${p.u}` : `Human ${p.u.slice(0, 8)}`}</span>
                  <span className={`rr-badge ${p.b ? "bot" : "human"}`}>{p.b ? "BOT" : "HUMAN"}</span>
                  <span className="rr-stats">
                    <span className="k">{t.kills}</span>/<span className="d">{t.deaths}</span>/
                    <span className="l">{t.loot}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="panel">
        <h3>Layers</h3>
        <div className="toggles">
          <Toggle label="Humans" on={props.view.humans} onChange={(v) => props.setView({ humans: v })} />
          <Toggle label="Bots" on={props.view.bots} onChange={(v) => props.setView({ bots: v })} />
          <Toggle label="Trails" on={props.view.trails} onChange={(v) => props.setView({ trails: v })} />
          <Toggle label="Labels" on={props.view.labels} onChange={(v) => props.setView({ labels: v })} />
          <Toggle label="Kill markers" on={props.view.kills} onChange={(v) => props.setView({ kills: v })} />
          <Toggle label="Death markers" on={props.view.deaths} onChange={(v) => props.setView({ deaths: v })} />
          <Toggle label="Loot markers" on={props.view.loot} onChange={(v) => props.setView({ loot: v })} />
          <Toggle label="Storm markers" on={props.view.storm} onChange={(v) => props.setView({ storm: v })} />
        </div>
      </section>

      <section className="panel">
        <h3>Heatmap overlay</h3>
        <div className="heat-picker">
          <button
            className={`heat-btn ${props.heat === null ? "on" : ""}`}
            onClick={() => props.setHeat(null)}
          >
            Off
          </button>
          {HEAT_TYPES.map((t) => (
            <button
              key={t}
              className={`heat-btn ${props.heat === t ? "on" : ""}`}
              style={{ color: HEAT_META[t].color }}
              onClick={() => props.setHeat(t)}
            >
              {HEAT_META[t].label}
            </button>
          ))}
        </div>
        {props.heat && (
          <div className="opacity-row">
            <label>Opacity</label>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={props.heatOpacity}
              onChange={(e) => props.setHeatOpacity(parseFloat(e.target.value))}
            />
          </div>
        )}
        {props.heat && <p className="heat-desc">{HEAT_META[props.heat].desc}</p>}
      </section>
    </aside>
  );
}

function MapCard({ m, active, onClick, count }: { m: MapConfig; active: boolean; onClick: () => void; count: number }) {
  return (
    <button className={`map-card ${active ? "active" : ""}`} onClick={onClick}>
      <img src={m.image} alt={m.label} />
      <div className="mc-label">
        <span>{m.label}</span>
        <span className="mc-count">{count}</span>
      </div>
    </button>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`toggle ${on ? "on" : ""}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="box" />
      {label}
    </label>
  );
}
