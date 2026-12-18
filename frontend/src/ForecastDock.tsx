import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { add, palette } from "./theme";
interface Props {
  hour: number;
  departure: string;
  playing: boolean;
  play: () => void;
  seek: (n: number) => void;
}
export function ForecastDock({ hour, departure, playing, play, seek }: Props) {
  const pct = (hour / 48) * 100;
  return (
    <div className="glass dock">
      <div className="controls">
        <button
          aria-label={playing ? "Pause forecast" : "Play forecast"}
          onClick={play}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          aria-label="Previous hour"
          onClick={() => seek(Math.max(0, hour - 1))}
        >
          <SkipBack />
        </button>
        <button
          aria-label="Next hour"
          onClick={() => seek(Math.min(48, hour + 1))}
        >
          <SkipForward />
        </button>
      </div>
      <div className="scale">
        <output
          style={{
            left:
              pct > 50
                ? "clamp(47%, calc(" + pct + "% - 54px), 100% - 176px)"
                : "clamp(-18px, calc(" + pct + "% - 54px), 19%)",
          }}
        >
          +{+hour.toFixed(1)}h ({add(departure, hour * 60)}) • Sync with Truck
        </output>
        <div className={"legend " + (pct > 50 ? "left-legend" : "")}>
          {["Low", "Mod", "High", "Severe", "No Travel"].map((v, i) => (
            <div key={v}>
              <i style={{ background: palette[i] }} />
              {v}
            </div>
          ))}
        </div>
        <div className="ticks">
          <i style={{ width: pct + "%" }} />
          {Array.from({ length: 49 }, (_, i) => (
            <em key={i} />
          ))}
        </div>
        <input
          type="range"
          aria-label="Forecast hour"
          min="0"
          max="48"
          step=".1"
          value={hour}
          onChange={(e) => seek(+e.target.value)}
        />
        <div className="hours">
          {Array.from({ length: 9 }, (_, i) => (
            <button key={i} onClick={() => seek(i * 6)}>
              {i ? "+" + i * 6 + "h" : "0h (Now)"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
