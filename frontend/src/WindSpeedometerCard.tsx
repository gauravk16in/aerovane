import { Check, Sun, Moon } from "lucide-react";
import { direction, type Route } from "./theme";

function Gauge({ speed }: { speed: number }) {
  return (
    <svg className="gauge" viewBox="0 0 50 50">
      <defs>
        <linearGradient id="wind">
          <stop stopColor="#508ad0" />
          <stop offset=".35" stopColor="#75b7ca" />
          <stop offset=".7" stopColor="#f4c35c" />
          <stop offset="1" stopColor="#e87556" />
        </linearGradient>
      </defs>
      <path
        d="M7 39A22 22 0 1 1 43 39"
        stroke="url(#wind)"
        strokeWidth="2.8"
        fill="none"
      />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d="M25 6v2"
          stroke="currentColor"
          opacity=".36"
          transform={"rotate(" + (i * 27 - 121) + " 25 26)"}
        />
      ))}
      <g transform={"rotate(" + Math.min(120, speed * 1.9 - 120) + " 25 26)"}>
        <path
          className="needle"
          d="M25 10L22.5 26a2.6 2.6 0 1 0 5 0Z"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}
interface Props {
  route: Route;
  interval: number;
  sample: (n: number) => void;
  load: number;
  dark: boolean;
  toggle: () => void;
  busy: boolean;
}
export function WindSpeedometerCard({
  route,
  interval,
  sample,
  load,
  dark,
  toggle,
  busy,
}: Props) {
  const checks = route.checks;
  const peak = checks.length
    ? checks.reduce((a, b) => (a.wind > b.wind ? a : b))
    : null;
  const speed = peak ? Math.round(peak.wind) : route.id === 3 ? 48 : 41;
  const vis = peak
    ? Math.min(...checks.map((c) => c.visibility)).toFixed(1)
    : dark
      ? "1.2"
      : "10";
  const night = peak ? !checks[0].day : dark;
  const condition = peak
    ? +vis < 3
      ? "Low Visibility"
      : checks.some((c) => c.rain > 0)
        ? night
          ? "Wet Roads"
          : "Wet Road Glare"
        : "Clear"
    : night
      ? "Patchy Fog"
      : "High Sun Glare";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <div className="hud">
      <div className="glass sample">
        <b>Sample:</b>
        {[10, 25, 50].map((n) => (
          <button
            disabled={busy}
            aria-pressed={n === interval}
            onClick={() => sample(n)}
            key={n}
          >
            {n} mi
            <Check />
          </button>
        ))}
      </div>
      <div
        className="glass wind"
        title={"Load " + load.toLocaleString("en-US") + " lb"}
      >
        <Gauge speed={speed} />
        <div>
          <b>Adaptive Wind Speedometer</b>
          <strong>
            {speed} mph {direction(peak?.direction ?? 315)}
          </strong>
          <small>
            {peak
              ? load.toLocaleString("en-US") +
                " lb • " +
                (peak.escalation_reason ? "Load Escalated" : "Peak Wind")
              : load > 40000
                ? "Peak Gusts • Crosswind Risk"
                : "Peak Gusts • " + load.toLocaleString("en-US") + " lb"}
          </small>
        </div>
        <svg
          className="streams"
          viewBox="0 0 80 38"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <path d="M1 15C27 4 40 19 54 12C63 6 53 -2 49 5M3 19C27 7 41 25 70 18C83 15 73 0 66 9Q64 12 65 14M12 22C33 15 41 27 61 25C71 24 70 39 59 34L57 31" />
        </svg>
      </div>
      <button
        className="glass conditions"
        aria-label={label}
        title={label}
        onClick={toggle}
      >
        {dark ? (
          <span className="moon">
            <Moon />
            <i />
          </span>
        ) : (
          <Sun />
        )}
        <span>
          <b>{night ? "Night" : "Daylight"} Corridor Conditions</b>
          <small>
            {night ? "Night" : "Daylight"} Haul • {condition} •{" "}
            {peak || night ? "Min" : "Clear"} Vis {vis} mi
          </small>
        </span>
      </button>
    </div>
  );
}
