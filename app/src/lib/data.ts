import type { Dataset, MatchMeta, EventsPayload } from "./types";

export const DAY_ORDER = [
  "February-10",
  "February-11",
  "February-12",
  "February-13",
  "February-14",
];

export const DAY_LABEL: Record<string, string> = {
  "February-10": "Feb 10",
  "February-11": "Feb 11",
  "February-12": "Feb 12",
  "February-13": "Feb 13",
  "February-14": "Feb 14",
};

/** Short human-readable id for a player (humans: short uuid; bots: numeric id). */
export function playerLabel(u: string): string {
  if (u.length >= 8 && u.indexOf("-") > 0) return u.slice(0, 8);
  return u;
}

export function humanColor(u: string, index: number): string {
  const palette = [
    "#4fd8ff", "#ffd54f", "#7dff6b", "#ff8fab",
    "#c792ff", "#ffa94d", "#4dffdf", "#ff6b6b",
  ];
  // stable per user id
  let h = 0;
  for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
}

export const BOT_COLOR = "#9aa0aa";

export function fmtTime(sec: number): string {
  if (!isFinite(sec)) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Build a Dataset from the fetched payloads. Precomputes per-match event
 * offsets so event lookups for a match are O(1).
 */
export function buildDataset(matches: MatchMeta[], events: EventsPayload): Dataset {
  const offs: number[] = new Array(matches.length);
  let acc = 0;
  for (let i = 0; i < matches.length; i++) {
    offs[i] = acc;
    acc += events.n[i];
  }
  return { matches, events, offs };
}
