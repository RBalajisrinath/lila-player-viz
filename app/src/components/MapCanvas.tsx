import { useEffect, useRef } from "react";
import type { Dataset, ViewOptions, EvtCode } from "../lib/types";
import { EVT } from "../lib/types";
import type { MapConfig } from "../lib/maps";
import { worldToUV } from "../lib/maps";
import { computeHeatmap, HEAT_META } from "../lib/heatmap";
import { BOT_COLOR, humanColor } from "../lib/data";

interface Props {
  ds: Dataset;
  map: MapConfig;
  matchIdx: number | null;
  view: ViewOptions;
  focusPlayer: number | null;
  heatOpacity: number;
  /** matches (indices) that the current heatmap filter applies to */
  heatMatches: number[];
  time: number;
  playing: boolean;
  speed: number;
  onTime: (t: number) => void;
  onHover: (info: TooltipInfo | null) => void;
}

export interface TooltipInfo {
  x: number; // screen coords
  y: number;
  title: string;
  lines: string[];
}

interface PPoint {
  x: number;
  z: number;
  t: number;
}

interface PlayerPath {
  vi: number; // player index in match roster
  color: string;
  bot: boolean;
  pts: PPoint[];
}

interface Marker {
  e: number;
  vi: number;
  t: number;
  x: number;
  z: number;
  bot: boolean;
}

interface MatchRenderData {
  paths: PlayerPath[];
  markers: Marker[];
}

const MARKER_SIZE = 7;

function drawSkull(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,0.85)";
  ctx.beginPath();
  ctx.arc(-r * 0.22, -r * 0.12, r * 0.13, 0, Math.PI * 2);
  ctx.arc(r * 0.22, -r * 0.12, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, r * 0.14);
  ctx.lineTo(r * 0.14, r * 0.14);
  ctx.lineTo(r * 0.08, r * 0.45);
  ctx.lineTo(-r * 0.08, r * 0.45);
  ctx.closePath();
  ctx.fill();
}

function drawCross(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.3);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, -r * 0.5);
  ctx.lineTo(r * 0.5, r * 0.5);
  ctx.moveTo(r * 0.5, -r * 0.5);
  ctx.lineTo(-r * 0.5, r * 0.5);
  ctx.stroke();
}

function drawBolt(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(r * 0.28, -r);
  ctx.lineTo(-r * 0.38, r * 0.12);
  ctx.lineTo(-r * 0.02, r * 0.12);
  ctx.lineTo(-r * 0.28, r);
  ctx.lineTo(r * 0.38, -r * 0.16);
  ctx.lineTo(r * 0.02, -r * 0.16);
  ctx.closePath();
  ctx.fill();
}

function drawDiamond(ctx: CanvasRenderingContext2D, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.5)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function MapCanvas(props: Props) {
  const { ds, map, onTime, onHover } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Refs the render loop reads without re-rendering React.
  const stateRef = useRef(props);
  stateRef.current = props;

  const imgRef = useRef<HTMLImageElement | null>(null);
  const matchDataRef = useRef<Map<number, MatchRenderData>>(new Map());
  const heatCacheRef = useRef<{ key: string; grid: Float32Array; max: number } | null>(null);
  const viewTransform = useRef({ zoom: 1, panX: 0, panY: 0 });
  const interactionRef = useRef({ dragging: false, lastX: 0, lastY: 0 });
  const markerScreenRef = useRef<{ sx: number; sy: number; mkIdx: number }[]>([]);
  const timeRef = useRef(0);

  // Load minimap image per map.
  useEffect(() => {
    matchDataRef.current.clear();
    heatCacheRef.current = null;
    const img = new Image();
    img.src = map.image;
    img.onload = () => {
      imgRef.current = img;
    };
    imgRef.current = null;
  }, [map.image]);

  function buildMatchData(mi: number): MatchRenderData {
    const cached = matchDataRef.current.get(mi);
    if (cached) return cached;
    const match = ds.matches[mi];
    const start = ds.offs[mi];
    const end = start + ds.events.n[mi];
    const ev = ds.events;

    const pathsMap = new Map<number, PlayerPath>();
    const markers: Marker[] = [];

    for (let i = start; i < end; i++) {
      const vi = ev.u[i];
      const roster = match.p[vi];
      const bot = roster.b;
      const t = ev.t[i];
      const x = ev.x[i];
      const z = ev.z[i];
      const e = ev.e[i] as EvtCode;

      if (e === EVT.Position || e === EVT.BotPosition) {
        let pp = pathsMap.get(vi);
        if (!pp) {
          pp = { vi, color: bot ? BOT_COLOR : humanColor(roster.u, vi), bot, pts: [] };
          pathsMap.set(vi, pp);
        }
        pp.pts.push({ x, z, t });
      } else {
        markers.push({ e, vi, t, x, z, bot });
      }
    }

    const data: MatchRenderData = { paths: [...pathsMap.values()], markers };
    matchDataRef.current.set(mi, data);
    return data;
  }

  function lerpPos(pts: PPoint[], t: number): { x: number; z: number } {
    if (pts.length === 0) return { x: 0, z: 0 };
    if (t <= pts[0].t) return { x: pts[0].x, z: pts[0].z };
    const last = pts[pts.length - 1];
    if (t >= last.t) return { x: last.x, z: last.z };
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = pts[lo];
    const b = pts[lo + 1];
    const span = b.t - a.t;
    const f = span > 0 ? (t - a.t) / span : 0;
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
  }

  const render = () => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (cw === 0 || ch === 0) return;
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    ctx.fillStyle = "#0a0d13";
    ctx.fillRect(0, 0, cw, ch);

    const fit = Math.min(cw, ch);
    const { zoom, panX, panY } = viewTransform.current;
    const size = fit * zoom;
    const imgX = cw / 2 - size / 2 + panX;
    const imgY = ch / 2 - size / 2 + panY;

    // world (x, z) -> screen px via UV projection
    const proj = (x: number, z: number): [number, number] => {
      const { u, v } = worldToUV(x, z, map);
      return [cw / 2 + (u - 0.5) * size + panX, ch / 2 + (v - 0.5) * size + panY];
    };

    // minimap image
    if (imgRef.current) {
      ctx.drawImage(imgRef.current, imgX, imgY, size, size);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(imgX, imgY, size, size);
    }

    const st = stateRef.current;
    const curTime = timeRef.current;

    // ---- heat overlay ----
    if (st.view.heat && st.heatOpacity > 0) {
      const gridSize = 220;
      let matches = st.heatMatches;
      if (st.matchIdx != null) matches = [st.matchIdx];
      const key = `${st.view.heat}|${st.map.id}|${st.matchIdx != null ? "m" + st.matchIdx : matches.join(",")}`;
      let heat = heatCacheRef.current;
      if (!heat || heat.key !== key) {
        const res = computeHeatmap(ds, matches, st.view.heat, st.map, gridSize);
        heat = { key, grid: res.grid, max: res.max };
        heatCacheRef.current = heat;
      }
      const off = document.createElement("canvas");
      off.width = gridSize;
      off.height = gridSize;
      const octx = off.getContext("2d")!;
      const idata = octx.createImageData(gridSize, gridSize);
      const meta = HEAT_META[st.view.heat];
      const c = hexToRgb(meta.color);
      for (let i = 0; i < gridSize * gridSize; i++) {
        const val = Math.min(1, Math.sqrt(heat.grid[i] / heat.max));
        const idx = i * 4;
        idata.data[idx] = c[0];
        idata.data[idx + 1] = c[1];
        idata.data[idx + 2] = c[2];
        idata.data[idx + 3] = Math.round(val * 235);
      }
      octx.putImageData(idata, 0, 0);
      ctx.save();
      ctx.globalAlpha = st.heatOpacity;
      ctx.drawImage(off, imgX, imgY, size, size);
      ctx.restore();
    }

    // ---- match rendering ----
    if (st.matchIdx != null) {
      const mi = st.matchIdx;
      const data = buildMatchData(mi);
      const match = ds.matches[mi];
      const { view: v, focusPlayer } = st;

      // paths
      for (const pp of data.paths) {
        if (focusPlayer != null && pp.vi !== focusPlayer) continue;
        if (pp.bot && !v.bots) continue;
        if (!pp.bot && !v.humans) continue;
        const pts = pp.pts;
        if (pts.length < 2) continue;

        // faint full trail
        if (v.trails) {
          ctx.beginPath();
          ctx.strokeStyle = pp.color;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = pp.bot ? 1.5 : 2;
          const [s0x, s0y] = proj(pts[0].x, pts[0].z);
          ctx.moveTo(s0x, s0y);
          for (let i = 1; i < pts.length; i++) {
            const [sx, sy] = proj(pts[i].x, pts[i].z);
            ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // active path up to current time
        ctx.beginPath();
        ctx.strokeStyle = pp.color;
        ctx.lineWidth = pp.bot ? 1.8 : 2.6;
        ctx.lineJoin = "round";
        let drawn = false;
        for (let i = 0; i < pts.length - 1; i++) {
          if (pts[i + 1].t > curTime) {
            if (pts[i].t <= curTime) {
              const mid = lerpPos(pts, curTime);
              const [a0x, a0y] = proj(pts[i].x, pts[i].z);
              const [a1x, a1y] = proj(mid.x, mid.z);
              ctx.moveTo(a0x, a0y);
              ctx.lineTo(a1x, a1y);
              drawn = true;
            }
            break;
          }
          if (i === 0) {
            const [s0x, s0y] = proj(pts[0].x, pts[0].z);
            ctx.moveTo(s0x, s0y);
          }
          const [sx, sy] = proj(pts[i + 1].x, pts[i + 1].z);
          ctx.lineTo(sx, sy);
          drawn = true;
        }
        if (drawn) ctx.stroke();

        // current position dot
        const pos = lerpPos(pts, curTime);
        const [px, py] = proj(pos.x, pos.z);
        ctx.beginPath();
        ctx.arc(px, py, pp.bot ? 3 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = pp.bot ? BOT_COLOR : pp.color;
        ctx.fill();
        if (!pp.bot) {
          ctx.beginPath();
          ctx.arc(px, py, 7, 0, Math.PI * 2);
          ctx.strokeStyle = pp.color;
          ctx.globalAlpha = 0.6;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // markers
      markerScreenRef.current = [];
      for (const mk of data.markers) {
        if (focusPlayer != null && mk.vi !== focusPlayer) continue;
        if (mk.t > curTime) continue;
        if (mk.bot && !v.bots) continue;
        if (!mk.bot && !v.humans) continue;
        const show =
          (v.kills && (mk.e === EVT.Kill || mk.e === EVT.BotKill)) ||
          (v.deaths && (mk.e === EVT.Killed || mk.e === EVT.BotKilled)) ||
          (v.storm && mk.e === EVT.KilledByStorm) ||
          (v.loot && mk.e === EVT.Loot);
        if (!show) continue;

        const [sx, sy] = proj(mk.x, mk.z);
        markerScreenRef.current.push({ sx, sy, mkIdx: markerScreenRef.current.length });
        ctx.save();
        ctx.translate(sx, sy);
        ctx.globalAlpha = 0.95;
        const r = MARKER_SIZE;
        if (mk.e === EVT.Kill || mk.e === EVT.BotKill) {
          drawSkull(ctx, r + (mk.e === EVT.Kill ? 1.5 : 0), mk.e === EVT.Kill ? "#ff3b3b" : "#ff8a3b");
        } else if (mk.e === EVT.Killed || mk.e === EVT.BotKilled) {
          drawCross(ctx, r, mk.e === EVT.Killed ? "#ff3b6b" : "#c56bff");
        } else if (mk.e === EVT.KilledByStorm) {
          drawBolt(ctx, r, "#4dffdf");
        } else if (mk.e === EVT.Loot) {
          drawDiamond(ctx, r * 0.8, "#ffd54f");
        }
        ctx.restore();
      }

      // player labels
      if (v.labels) {
        ctx.font = "10px 'Inter', system-ui, sans-serif";
        for (const pp of data.paths) {
          if (focusPlayer != null && pp.vi !== focusPlayer) continue;
          const pos = lerpPos(pp.pts, curTime);
          const [sx, sy] = proj(pos.x, pos.z);
          ctx.fillStyle = "rgba(255,255,255,0.9)";
          ctx.fillText(match.p[pp.vi]?.u.slice(0, 6) ?? "", sx + 8, sy - 6);
        }
      }
    }
  };

  // playback + render loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastSync = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const st = stateRef.current;
      if (st.playing) {
        const dur = st.matchIdx != null ? ds.matches[st.matchIdx].dur : 0;
        timeRef.current = Math.min(dur, timeRef.current + dt * st.speed);
        if (now - lastSync > 100) {
          lastSync = now;
          onTime(timeRef.current);
        }
      }
      render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sync external time (scrubber / seek) into the render loop; always on
  // pause, and once when playback first starts (e.g. replay from the end)
  const wasPlayingRef = useRef(props.playing);
  useEffect(() => {
    if (!props.playing || !wasPlayingRef.current) {
      timeRef.current = props.time;
    }
    wasPlayingRef.current = props.playing;
  }, [props.time, props.playing]);

  // clear caches when match/map changes; time is driven by the App state
  useEffect(() => {
    heatCacheRef.current = null;
    markerScreenRef.current = [];
  }, [props.matchIdx, map.id]);

  // interactions: drag to pan, wheel to zoom, hover tooltips
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const inter = interactionRef.current;

    const onDown = (e: PointerEvent) => {
      inter.dragging = true;
      inter.lastX = e.clientX;
      inter.lastY = e.clientY;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (inter.dragging) {
        viewTransform.current.panX += e.clientX - inter.lastX;
        viewTransform.current.panY += e.clientY - inter.lastY;
        inter.lastX = e.clientX;
        inter.lastY = e.clientY;
        onHover(null);
      } else {
        const rect = canvas.getBoundingClientRect();
        handleHover(e.clientX - rect.left, e.clientY - rect.top);
      }
    };
    const onUp = () => {
      inter.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      viewTransform.current.zoom = Math.min(14, Math.max(0.6, viewTransform.current.zoom * factor));
    };
    const onLeave = () => onHover(null);

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("pointerleave", onLeave);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("pointerleave", onLeave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleHover(lx: number, ly: number) {
    const st = stateRef.current;
    if (st.matchIdx == null) {
      onHover(null);
      return;
    }
    const data = matchDataRef.current.get(st.matchIdx);
    if (!data) {
      onHover(null);
      return;
    }
    const best = markerScreenRef.current
      .map((m) => ({ m, d: (m.sx - lx) ** 2 + (m.sy - ly) ** 2 }))
      .filter((x) => x.d < 13 * 13)
      .sort((a, b) => a.d - b.d)[0];
    if (!best) {
      onHover(null);
      return;
    }
    const mk = data.markers[best.m.mkIdx];
    if (!mk) {
      onHover(null);
      return;
    }
    const match = ds.matches[st.matchIdx];
    const player = match.p[mk.vi];
    const name = player ? (player.b ? `Bot ${player.u}` : `Human ${player.u.slice(0, 8)}`) : "?";
    const eName =
      mk.e === EVT.Kill
        ? "Kill (human v human)"
        : mk.e === EVT.BotKill
          ? "Kill (human v bot)"
          : mk.e === EVT.Killed
            ? "Death (by human)"
            : mk.e === EVT.BotKilled
              ? "Death (by bot)"
              : mk.e === EVT.KilledByStorm
                ? "Storm death"
                : "Loot";
    onHover({
      x: best.m.sx,
      y: best.m.sy - 12,
      title: eName,
      lines: [name, `t +${mk.t.toFixed(0)}s`, `(${mk.x.toFixed(0)}, ${mk.z.toFixed(0)})`],
    });
  }

  return (
    <div ref={containerRef} className="map-canvas-wrap">
      <canvas ref={canvasRef} className="map-canvas" />
    </div>
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
