import { useMemo } from "react";
import type { Dataset } from "../lib/types";
import { EVT } from "../lib/types";
import { fmtTime } from "../lib/data";

interface Props {
  ds: Dataset;
  matchIdx: number;
  dur: number;
  time: number;
  setTime: (t: number) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  speed: number;
  setSpeed: (s: number) => void;
}

const SPEEDS = [1, 2, 4, 8];

export function Timeline({ ds, matchIdx, dur, time, setTime, playing, setPlaying, speed, setSpeed }: Props) {
  const ticks = useMemo(() => {
    const ev = ds.events;
    const start = ds.offs[matchIdx];
    const end = start + ev.n[matchIdx];
    const marks: { t: number; kind: "kill" | "storm" }[] = [];
    for (let i = start; i < end; i++) {
      const e = ev.e[i];
      if (
        e === EVT.Kill ||
        e === EVT.BotKill ||
        e === EVT.Killed ||
        e === EVT.BotKilled
      ) {
        marks.push({ t: ev.t[i], kind: "kill" });
      } else if (e === EVT.KilledByStorm) {
        marks.push({ t: ev.t[i], kind: "storm" });
      }
    }
    return marks;
  }, [ds, matchIdx]);

  const pct = dur > 0 ? Math.min(100, (time / dur) * 100) : 0;

  const seek = (t: number) => {
    setPlaying(false);
    setTime(Math.max(0, Math.min(dur, t)));
  };

  return (
    <div className="timeline">
      <div className="tl-controls">
        <button className="tl-btn" title="Restart" onClick={() => seek(0)}>
          ⏮
        </button>
        <button
          className="tl-btn play"
          title={playing ? "Pause" : "Play"}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? "⏸" : "▶"}
        </button>
        <button className="tl-btn" title="Jump to end" onClick={() => seek(dur)}>
          ⏭
        </button>
        <span className="tl-time">
          {fmtTime(time)} / {fmtTime(dur)}
        </span>
      </div>

      <div className="tl-scrub">
        <input
          type="range"
          className="scrubber"
          min={0}
          max={dur}
          step={0.5}
          value={time}
          onChange={(e) => seek(parseFloat(e.target.value))}
          style={{ ["--pct" as never]: `${pct}%` }}
        />
        <div className="ticks">
          {ticks.map((tk, i) => (
            <span
              key={i}
              className={`tick ${tk.kind === "storm" ? "storm" : "kill"}`}
              style={{ left: `${dur > 0 ? (tk.t / dur) * 100 : 0}%` }}
            />
          ))}
        </div>
      </div>

      <div className="tl-speed">
        {SPEEDS.map((s) => (
          <button
            key={s}
            className={`speed ${speed === s ? "on" : ""}`}
            onClick={() => setSpeed(s)}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}
