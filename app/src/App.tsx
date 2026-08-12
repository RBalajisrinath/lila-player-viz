import { useEffect, useMemo, useState, useCallback } from "react";
import { buildDataset, DAY_LABEL } from "./lib/data";
import { getMap, MAPS } from "./lib/maps";
import type { Dataset, EvtCode, MatchMeta, ViewOptions } from "./lib/types";
import { EVT } from "./lib/types";
import { MapCanvas, type TooltipInfo } from "./components/MapCanvas";
import { Sidebar } from "./components/Sidebar";
import { Timeline } from "./components/Timeline";
import { Legend } from "./components/Legend";
import { HEAT_TYPES, HEAT_META } from "./lib/heatmap";

interface Summary {
  kills: number;
  deaths: number;
  loot: number;
  storm: number;
  positions: number;
}

export type { Summary };

export function computeSummaries(ds: Dataset): Summary[] {
  const out: Summary[] = ds.matches.map(() => ({
    kills: 0,
    deaths: 0,
    loot: 0,
    storm: 0,
    positions: 0,
  }));
  const { events: ev, offs } = ds;
  for (let mi = 0; mi < ds.matches.length; mi++) {
    const s = out[mi];
    const start = offs[mi];
    const end = start + ev.n[mi];
    for (let i = start; i < end; i++) {
      const e = ev.e[i] as EvtCode;
      if (e === EVT.Kill || e === EVT.BotKill) s.kills++;
      else if (e === EVT.Killed || e === EVT.BotKilled) s.deaths++;
      else if (e === EVT.KilledByStorm) {
        s.deaths++;
        s.storm++;
      } else if (e === EVT.Loot) s.loot++;
      else s.positions++;
    }
  }
  return out;
}

export function App() {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mapId, setMapId] = useState("AmbroseValley");
  const [days, setDays] = useState<Set<string>>(new Set([
    "February-10",
    "February-11",
    "February-12",
    "February-13",
    "February-14",
  ]));
  const [matchIdx, setMatchIdx] = useState<number | null>(null);
  const [focusPlayer, setFocusPlayer] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [hover, setHover] = useState<TooltipInfo | null>(null);
  const [heat, setHeat] = useState<ViewOptions["heat"]>(null);
  const [heatOpacity, setHeatOpacity] = useState(0.65);

  const [view, setView] = useState<ViewOptions>({
    humans: true,
    bots: true,
    kills: true,
    deaths: true,
    loot: false,
    storm: true,
    trails: true,
    labels: true,
    heat: null,
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("data/matches.json").then((r) => r.json()),
      fetch("data/events.json").then((r) => r.json()),
    ])
      .then(([matches, events]) => {
        if (cancelled) return;
        setDs(buildDataset(matches as MatchMeta[], events as never));
      })
      .catch((e) => {
        if (!cancelled) setLoadError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const summaries = useMemo(() => (ds ? computeSummaries(ds) : []), [ds]);
  const map = getMap(mapId);

  // filtered matches for the sidebar list
  const filteredMatches = useMemo(() => {
    if (!ds) return [];
    const q = search.trim().toLowerCase();
    return ds.matches
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => m.map === mapId && days.has(m.day))
      .filter(({ m }) => !q || m.id.toLowerCase().includes(q))
      .sort((a, b) => (a.m.day < b.m.day ? -1 : a.m.day > b.m.day ? 1 : a.m.id < b.m.id ? -1 : 1));
  }, [ds, mapId, days, search]);

  // heatmap filter: if a match is selected, heat over that match; else over filtered matches
  const heatMatches = useMemo(() => {
    if (!ds) return [];
    if (matchIdx != null) return [matchIdx];
    return filteredMatches.map(({ i }) => i);
  }, [ds, matchIdx, filteredMatches]);

  const selMatch = matchIdx != null && ds ? ds.matches[matchIdx] : null;

  const toggleDay = (d: string) => {
    const next = new Set(days);
    if (next.has(d)) next.delete(d);
    else next.add(d);
    setDays(next);
    if (matchIdx != null && ds && !next.has(ds.matches[matchIdx].day)) {
      setMatchIdx(null);
      setFocusPlayer(null);
      setPlaying(false);
    }
  };

  const selectMatch = (i: number | null) => {
    setMatchIdx(i);
    setFocusPlayer(null);
    setTime(i != null && ds ? ds.matches[i].dur : 0);
    setPlaying(false);
  };

  const selectMap = (id: string) => {
    setMapId(id);
    setMatchIdx(null);
    setFocusPlayer(null);
    setPlaying(false);
  };

  const onTimeChange = useCallback((t: number) => setTime(t), []);

  const setViewPartial = (patch: Partial<ViewOptions>) => setView((v) => ({ ...v, ...patch }));

  // keep heat in sync with view.heat
  useEffect(() => {
    setViewPartial({ heat });
  }, [heat]);

  const stats = useMemo(() => {
    if (!ds) return null;
    let kills = 0,
      deaths = 0,
      loot = 0,
      storm = 0,
      humans = 0,
      bots = 0;
    ds.matches.forEach((m, i) => {
      const s = summaries[i];
      kills += s.kills;
      deaths += s.deaths;
      loot += s.loot;
      storm += s.storm;
      humans += m.hu;
      bots += m.bo;
    });
    return { kills, deaths, loot, storm, humans, bots, matches: ds.matches.length };
  }, [ds, summaries]);

  if (loadError) {
    return <div className="load-error">Failed to load data: {loadError}</div>;
  }

  if (!ds || !stats) {
    return (
      <div className="loading">
        <div className="spinner" />
        <p>Loading telemetry…</p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">LB</div>
          <div>
            <h1>LILA BLACK</h1>
            <p>Player Journey Explorer</p>
          </div>
        </div>
        <div className="topbar-stats">
          <span className="stat"><b>{stats.matches}</b> matches</span>
          <span className="stat"><b>{stats.humans}</b> humans</span>
          <span className="stat"><b>{stats.bots}</b> bots</span>
          <span className="stat kills"><b>{stats.kills}</b> kills</span>
          <span className="stat deaths"><b>{stats.deaths}</b> deaths</span>
          <span className="stat loot"><b>{stats.loot}</b> loot</span>
          <span className="stat storm"><b>{stats.storm}</b> storm</span>
        </div>
        <div className="topbar-day">{selMatch ? selMatch.day : [...days].map((d) => DAY_LABEL[d] ?? d).join(" · ")}</div>
      </header>

      <div className="main">
        <Sidebar
          ds={ds}
          mapId={mapId}
          days={days}
          toggleDay={toggleDay}
          matches={filteredMatches}
          summaries={summaries}
          matchIdx={matchIdx}
          selectMatch={selectMatch}
          focusPlayer={focusPlayer}
          setFocusPlayer={setFocusPlayer}
          search={search}
          setSearch={setSearch}
          view={view}
          setView={setViewPartial}
          onMap={selectMap}
          heat={heat}
          setHeat={setHeat}
          heatOpacity={heatOpacity}
          setHeatOpacity={setHeatOpacity}
        />

        <div className="stage">
          <div className="stage-head">
            <div className="stage-title">
              <span className={`map-dot map-dot-${map.id}`} />
              {map.label}
              {selMatch && (
                <span className="match-tag">
                  {selMatch.id.slice(0, 8)} · {selMatch.hu}h/{selMatch.bo}b · {(selMatch.dur / 60).toFixed(1)} min
                </span>
              )}
            </div>
            <div className="mode-badges">
              {heat && <span className="badge heat">{HEAT_META[heat].label} heatmap</span>}
              {matchIdx == null && <span className="badge">overview</span>}
            </div>
          </div>

          <div className="stage-map">
            <MapCanvas
              ds={ds}
              map={map}
              matchIdx={matchIdx}
              view={view}
              focusPlayer={focusPlayer}
              heatOpacity={heatOpacity}
              heatMatches={heatMatches}
              time={time}
              playing={playing}
              speed={speed}
              onTime={onTimeChange}
              onHover={setHover}
            />
            <Legend heat={heat} matchActive={matchIdx != null} />
            {hover && (
              <div className="tooltip" style={{ left: hover.x + 12, top: hover.y - 8 }}>
                <div className="tooltip-title">{hover.title}</div>
                {hover.lines.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            )}
            <div className="map-hint">drag to pan · scroll to zoom</div>
            {matchIdx == null && (
              <div className="empty-state">
                <div className="es-title">No match selected</div>
                <div className="es-sub">Pick a match on the left to explore player journeys.</div>
                <div className="es-sub">Or turn on a heatmap to see aggregate zones.</div>
              </div>
            )}
          </div>

          {selMatch && matchIdx != null && (
            <Timeline
              ds={ds}
              matchIdx={matchIdx}
              dur={selMatch.dur}
              time={time}
              setTime={(t) => {
                setTime(t);
                onTimeChange(t);
              }}
              playing={playing}
              setPlaying={(p) => {
                if (p && time >= selMatch.dur - 0.01) setTime(0);
                setPlaying(p);
              }}
              speed={speed}
              setSpeed={setSpeed}
            />
          )}
        </div>
      </div>
    </div>
  );
}
