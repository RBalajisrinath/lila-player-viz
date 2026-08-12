/**
 * Map configuration and world->minimap coordinate mapping.
 *
 * The README provides per-map origin + scale and a two-step formula:
 *   u = (x - origin_x) / scale
 *   v = (z - origin_z) / scale
 *   pixel_x = u * 1024
 *   pixel_y = (1 - v) * 1024
 *
 * Minimap images shipped with the dataset are higher-res (4320 / 2160 / 9000),
 * but the README's formula is defined against a 1024x1024 space, so we render
 * everything in normalized UV (0..1) space and scale to the canvas. The
 * `y` column is elevation and is ignored for 2D plotting.
 */

export interface MapConfig {
  id: string;
  label: string;
  scale: number;
  originX: number;
  originZ: number;
  image: string;
  blurb: string;
}

export const MAPS: MapConfig[] = [
  {
    id: "AmbroseValley",
    label: "Ambrose Valley",
    scale: 900,
    originX: -370,
    originZ: -473,
    image: "data/minimaps/AmbroseValley_Minimap.png",
    blurb: "Primary / most played map",
  },
  {
    id: "GrandRift",
    label: "Grand Rift",
    scale: 581,
    originX: -290,
    originZ: -290,
    image: "data/minimaps/GrandRift_Minimap.png",
    blurb: "Secondary map",
  },
  {
    id: "Lockdown",
    label: "Lockdown",
    scale: 1000,
    originX: -500,
    originZ: -500,
    image: "data/minimaps/Lockdown_Minimap.png",
    blurb: "Small / close-quarters",
  },
];

export function getMap(id: string): MapConfig {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

export interface UV {
  u: number;
  v: number;
}

/** World (x, z) -> UV in [0,1] where (0,0) is top-left of the minimap. */
export function worldToUV(x: number, z: number, map: MapConfig): UV {
  return {
    u: (x - map.originX) / map.scale,
    v: (z - map.originZ) / map.scale,
  };
}

export function isOnMap(x: number, z: number, map: MapConfig, margin = 0.05): boolean {
  const { u, v } = worldToUV(x, z, map);
  return u >= -margin && u <= 1 + margin && v >= -margin && v <= 1 + margin;
}
