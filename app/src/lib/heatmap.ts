import type { Dataset, HeatType } from "./types";
import { eventHeat } from "./types";
import type { MapConfig } from "./maps";
import { worldToUV } from "./maps";

export const HEAT_META: Record<
  HeatType,
  { label: string; color: string; desc: string }
> = {
  traffic: { label: "Traffic", color: "#3ea6ff", desc: "All movement (human + bot positions)" },
  kills: { label: "Kills", color: "#ff5252", desc: "Kill events (Kill + BotKill)" },
  deaths: { label: "Deaths", color: "#c56bff", desc: "Death events (Killed + BotKilled + storm)" },
  loot: { label: "Loot", color: "#ffd54f", desc: "Loot pickups" },
  storm: { label: "Storm", color: "#4dffdf", desc: "Storm deaths" },
};

export const HEAT_TYPES: HeatType[] = ["traffic", "kills", "deaths", "loot", "storm"];

export interface HeatResult {
  grid: Float32Array;
  max: number;
}

/**
 * Compute a density grid in UV space from events belonging to the given
 * matches. Each qualifying event splats a small radial weight onto the grid,
 * then a cheap box blur smooths it into readable "zones".
 */
export function computeHeatmap(
  ds: Dataset,
  matchIdx: number[],
  type: HeatType,
  map: MapConfig,
  gridSize: number,
  splatRadius = 1.5
): HeatResult {
  const g = gridSize;
  const grid = new Float32Array(g * g);
  const { events: ev, offs } = ds;

  for (const mi of matchIdx) {
    const start = offs[mi];
    const end = start + ev.n[mi];
    for (let i = start; i < end; i++) {
      if (eventHeat(ev.e[i] as never) !== type) continue;
      const { u, v } = worldToUV(ev.x[i], ev.z[i], map);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const cx = Math.min(g - 1, Math.max(0, Math.round(u * g)));
      const cy = Math.min(g - 1, Math.max(0, Math.round(v * g)));
      const r = Math.max(1, Math.round(splatRadius));
      const x0 = Math.max(0, cx - r);
      const x1 = Math.min(g - 1, cx + r);
      const y0 = Math.max(0, cy - r);
      const y1 = Math.min(g - 1, cy + r);
      for (let yy = y0; yy <= y1; yy++) {
        const dy = yy - cy;
        for (let xx = x0; xx <= x1; xx++) {
          const dx = xx - cx;
          const d2 = dx * dx + dy * dy;
          if (d2 > r * r) continue;
          grid[yy * g + xx] += 1 - Math.sqrt(d2) / (r + 1);
        }
      }
    }
  }

  // box blur (3x3) to smooth binning artifacts
  const blurred = new Float32Array(g * g);
  for (let y = 0; y < g; y++) {
    for (let x = 0; x < g; x++) {
      let s = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= g) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= g) continue;
          s += grid[yy * g + xx];
          n++;
        }
      }
      blurred[y * g + x] = n ? s / n : 0;
    }
  }

  let max = 0;
  for (let i = 0; i < blurred.length; i++) if (blurred[i] > max) max = blurred[i];
  return { grid: blurred, max: max || 1 };
}
