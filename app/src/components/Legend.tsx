import type { ViewOptions } from "../lib/types";
import { HEAT_META } from "../lib/heatmap";

export function Legend({ heat, matchActive }: { heat: ViewOptions["heat"]; matchActive: boolean }) {
  return (
    <div className="legend">
      <div className="legend-title">Legend</div>
      {matchActive && (
        <>
          <div className="lg-row"><span className="sw" style={{ background: "#4fd8ff" }} /> Human path</div>
          <div className="lg-row"><span className="sw" style={{ background: "#9aa0aa" }} /> Bot path</div>
          <div className="lg-row"><span className="sw skull" /> Kill</div>
          <div className="lg-row"><span className="sw cross" /> Death</div>
          <div className="lg-row"><span className="sw bolt" /> Storm death</div>
          <div className="lg-row"><span className="sw gem" /> Loot</div>
        </>
      )}
      {heat && (
        <div className="lg-row heat">
          <span className="sw" style={{ background: HEAT_META[heat].color }} />
          {HEAT_META[heat].label}
        </div>
      )}
    </div>
  );
}
