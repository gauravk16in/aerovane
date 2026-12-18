import { Moon, Sun, CircleMinus } from "lucide-react";
import { clock, levels, direction, type Check } from "./theme";
export function Popup({
  check: c,
  index,
  close,
  demo = false,
}: {
  check: Check;
  index: number;
  close: () => void;
  demo?: boolean;
}) {
  return (
    <button
      className="glass popup"
      aria-label="Close checkpoint"
      onClick={close}
    >
      <b>
        Checkpoint #{index} (Mile {Math.round(c.mile)}) •{" "}
        <span title="Checkpoint arrival time estimated from route distance and duration">
          ETA ≈{clock(new Date(c.eta))}
        </span>{" "}
        {c.day ? <Sun /> : <Moon />}
      </b>
      <div className={"badge tier" + c.risk}>
        <CircleMinus />
        {levels[c.risk].toUpperCase()}
        {c.risk !== 4 ? " RISK" : ""}
        {c.escalation_reason && " (Load Escalated)"}
      </div>
      <div className="readings">
        <div>
          Wind: {c.wind} mph {direction(c.direction)}{" "}
          {demo &&
            c.escalation_reason &&
            (c.risk === 4 ? "(Load >30,000 lb)" : "(Load >40,000 lb)")}
        </div>
        {!demo && c.escalation_reason && <div>{c.escalation_reason}</div>}
        <div>
          Rain: {c.rain} in/hr
          {(!demo || c.snow > 0) && " • Snow: " + c.snow + " in/hr"}
        </div>
        <div>
          Visibility: {c.visibility} mi{" "}
          {demo && (c.day ? "(Wet Road Glare)" : "(Night Fog)")}
        </div>
      </div>
    </button>
  );
}
