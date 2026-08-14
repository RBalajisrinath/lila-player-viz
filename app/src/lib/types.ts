/** Event codes used in the compact events.json payload. */
export const EVT = {
  Position: 0,
  BotPosition: 1,
  Kill: 2,
  Killed: 3,
  BotKill: 4,
  BotKilled: 5,
  KilledByStorm: 6,
  Loot: 7,
} as const;

export type EvtCode = (typeof EVT)[keyof typeof EVT];

/** Reverse mapping for tooltips / legend. */
export const EVT_NAME: Record<number, string> = {
  [EVT.Position]: "Position",
  [EVT.BotPosition]: "BotPosition",
  [EVT.Kill]: "Kill",
  [EVT.Killed]: "Killed",
  [EVT.BotKill]: "BotKill",
  [EVT.BotKilled]: "BotKilled",
  [EVT.KilledByStorm]: "KilledByStorm",
  [EVT.Loot]: "Loot",
};

/** Which metric a raw event feeds into. */
export type HeatType = "traffic" | "kills" | "deaths" | "loot" | "storm";

export function eventHeat(e: EvtCode): HeatType | null {
  switch (e) {
    case EVT.Position:
    case EVT.BotPosition:
      return "traffic";
    case EVT.Kill:
    case EVT.BotKill:
      return "kills";
    case EVT.Killed:
    case EVT.BotKilled:
      return "deaths";
    case EVT.KilledByStorm:
      return "storm";
    case EVT.Loot:
      return "loot";
  }
  return null;
}

/** Is this a human-authored combat / storm / loot event? */
export function isHumanEvent(e: EvtCode): boolean {
  return (
    e === EVT.Position ||
    e === EVT.Kill ||
    e === EVT.Killed ||
    e === EVT.BotKill ||
    e === EVT.BotKilled ||
    e === EVT.KilledByStorm ||
    e === EVT.Loot
  );
}

/** A single player's roster entry within a match. */
export interface RosterPlayer {
  u: string; // user id (uuid = human, numeric = bot)
  b: boolean; // is bot
}

/** Match metadata as produced by scripts/build_data.py */
export interface MatchMeta {
  id: string;
  map: string;
  day: string;
  dur: number; // seconds (raw ts delta convention)
  p: RosterPlayer[];
  hu: number;
  bo: number;
}

/** Parallel-array payload loaded from events.json */
export interface EventsPayload {
  n: number[]; // event count per match
  u: number[]; // player index within match roster
  t: number[]; // elapsed seconds within match
  x: number[];
  z: number[];
  e: number[];
}

export interface ViewOptions {
  humans: boolean;
  bots: boolean;
  kills: boolean;
  deaths: boolean;
  loot: boolean;
  storm: boolean;
  trails: boolean;
  heat: HeatType | null;
  labels: boolean;
}

export interface Dataset {
  matches: MatchMeta[];
  events: EventsPayload;
  /** Cumulative event offset per match: offs[i] = start index of match i's events. */
  offs: number[];
}
