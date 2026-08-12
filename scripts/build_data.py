"""
build_data.py

Converts the raw LILA BLACK parquet telemetry into compact static JSON
assets that the browser tool can load directly (no backend needed).

Outputs (into <out_dir>):
  matches.json   - match metadata index (map, day, duration, roster, counts)
  events.json    - all events as parallel arrays, grouped by match, sorted by ts
  minimaps/*.png - minimap images normalized to 1024x1024

Key data findings encoded here:
  1. `ts` is declared timestamp[ms] in parquet, but the RAW int64 deltas are
     actually SECONDS (verified: humans move ~2 units/s and matches span
     minutes; absolute value is a red herring - a seconds-since-1970 value).
     We normalize per match to elapsed seconds: t = raw_int - match_start_int.
  2. `event` is a binary column; decode utf-8.
  3. Human vs bot is determined by user_id shape (UUID => human, numeric => bot).
"""
import json
import os
import sys

import numpy as np
import pyarrow.parquet as pq
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "player_data")
MINIMAP_SRC = os.path.join(DATA_DIR, "minimaps")
OUT_DIR = os.path.join(ROOT, "app", "public", "data")

# Event string -> compact code
EVENT_CODES = {
    b"Position": 0,
    b"BotPosition": 1,
    b"Kill": 2,
    b"Killed": 3,
    b"BotKill": 4,
    b"BotKilled": 5,
    b"KilledByStorm": 6,
    b"Loot": 7,
}
EVENT_NAMES = {v: k.decode() for k, v in EVENT_CODES.items()}

MINIMAP_SIZE = 1024


def is_bot(user_id: str) -> bool:
    """Bots have short numeric ids; humans have UUIDs."""
    u = user_id.replace("-", "")
    is_uuid = len(u) == 32 and all(c in "0123456789abcdefABCDEF" for c in u)
    return not is_uuid


def iter_files():
    for day in sorted(os.listdir(DATA_DIR)):
        daypath = os.path.join(DATA_DIR, day)
        if not os.path.isdir(daypath) or not day.startswith("February"):
            continue
        for f in sorted(os.listdir(daypath)):
            if f.startswith("."):
                continue
            yield day, os.path.join(daypath, f)


def main():
    matches = []            # match metadata, in id-insertion order
    match_index = {}        # match_id -> index in matches
    roster_map = {}         # match_id -> {user_id: player_index}
    event_buckets = []      # parallel to matches: list of event arrays

    unknown_events = set()

    for day, path in iter_files():
        fname = os.path.basename(path)
        try:
            t = pq.read_table(path)
        except Exception as e:  # pragma: no cover
            print(f"SKIP {path}: {e}")
            continue

        df = t.to_pandas()
        mid = df["match_id"].iloc[0]
        map_id = df["map_id"].iloc[0]
        uid = df["user_id"].iloc[0]
        bot = is_bot(uid)

        if mid not in match_index:
            match_index[mid] = len(matches)
            matches.append({
                "id": mid,
                "map": map_id,
                "day": day.replace("_", "-"),
                "start": None,
                "end": None,
                "p": [],
            })
            roster_map[mid] = {}
            event_buckets.append([])

        mi = match_index[mid]
        m = matches[mi]

        if uid not in roster_map[mid]:
            roster_map[mid][uid] = len(m["p"])
            m["p"].append({"u": uid, "b": bot})

        ui = roster_map[mid][uid]
        ts_ms = df["ts"].astype("int64").to_numpy()  # raw ints (interpreted as seconds)
        x = df["x"].to_numpy(dtype=np.float32)
        z = df["z"].to_numpy(dtype=np.float32)
        evs = df["event"].tolist()

        start = m["start"]
        if start is None:
            m["start"] = int(ts_ms.min())
        else:
            m["start"] = min(start, int(ts_ms.min()))
        m["end"] = int(ts_ms.max()) if m["end"] is None else max(m["end"], int(ts_ms.max()))

        bucket = event_buckets[mi]
        t_rel = ts_ms - m["start"]
        for i in range(len(df)):
            e = evs[i]
            if e not in EVENT_CODES:
                unknown_events.add(e)
                continue
            bucket.append((int(t_rel[i]), float(x[i]), float(z[i]), EVENT_CODES[e], ui))

    # --- finalize matches, sort events per match by ts ---
    n_events = 0
    counts = []
    u_arr, t_arr, x_arr, z_arr, e_arr = [], [], [], [], []
    for mi, m in enumerate(matches):
        m["dur"] = m["end"] - m["start"]  # seconds (raw delta convention)
        bucket = sorted(event_buckets[mi], key=lambda r: r[0])
        counts.append(len(bucket))
        n_events += len(bucket)
        for (t, x, z, e, ui) in bucket:
            t_arr.append(t)
            x_arr.append(x)
            z_arr.append(z)
            e_arr.append(e)
            u_arr.append(ui)
        # keep roster; sort humans first
        m["p"].sort(key=lambda p: (p["b"], p["u"]))
        # drop raw id strings that are too long? keep as-is (UUID)
        m.pop("start", None)
        m.pop("end", None)

    # human/bot counts
    for m in matches:
        m["hu"] = sum(1 for p in m["p"] if not p["b"])
        m["bo"] = len(m["p"]) - m["hu"]

    os.makedirs(os.path.join(OUT_DIR, "minimaps"), exist_ok=True)

    # matches.json
    with open(os.path.join(OUT_DIR, "matches.json"), "w", encoding="utf-8") as f:
        json.dump(matches, f)

    # events.json (parallel arrays)
    with open(os.path.join(OUT_DIR, "events.json"), "w", encoding="utf-8") as f:
        json.dump({
            "n": counts,
            "u": u_arr,
            "t": t_arr,
            "x": x_arr,
            "z": z_arr,
            "e": e_arr,
        }, f)

    # minimaps resized
    for name in os.listdir(MINIMAP_SRC):
        if not name.startswith("."):
            im = Image.open(os.path.join(MINIMAP_SRC, name))
            im = im.convert("RGB") if im.mode != "RGBA" else im
            im = im.resize((MINIMAP_SIZE, MINIMAP_SIZE), Image.LANCZOS)
            out_name = os.path.splitext(name)[0] + ".png"
            im.save(os.path.join(OUT_DIR, "minimaps", out_name), "PNG")
            print("minimap:", name, "->", out_name)

    print(f"matches: {len(matches)}")
    print(f"events: {n_events}")
    print(f"unknown events: {sorted(e.decode() for e in unknown_events)}")
    print(f"output -> {OUT_DIR}")


if __name__ == "__main__":
    main()
