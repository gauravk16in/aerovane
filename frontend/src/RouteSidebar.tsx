import {
  CalendarDays,
  Check,
  Weight,
  Star,
  CircleMinus,
  Route as RoutesIcon,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  arrivalTime,
  duration,
  levels,
  palette,
  suggestedDeparture,
  type Route,
  type Trip,
} from "./theme";

interface Props {
  trip: Trip;
  routes: Route[];
  displayedDeparture: string;
  live: boolean;
  selected: number;
  choose: (n: number) => void;
  plan: (t: Trip, forceLive?: boolean) => Promise<boolean>;
  busy: boolean;
  error: string;
  reset: () => void;
}
export function RouteSidebar({
  trip,
  routes,
  selected,
  choose,
  plan,
  busy,
  error,
  live,
  displayedDeparture,
  reset,
}: Props) {
  const [draft, edit] = useState(trip);
  const [open, show] = useState(false);
  const [editing, setEditing] = useState(false);
  const [weight, setWeight] = useState<string | null>(null);
  function setLoad(load: number) {
    setWeight(null);
    if (
      load !== trip.load &&
      Number.isFinite(load) &&
      load >= 0 &&
      load <= 1000000
    )
      plan({ ...trip, load: Math.round(load) });
  }
  const date = new Date(trip.departure);
  const departure = live
    ? (date.toDateString() === new Date().toDateString()
        ? "Today"
        : date.toLocaleDateString()) +
      ", " +
      trip.departure.slice(11, 16)
    : "Today, " + displayedDeparture.slice(11, 16);
  const start = () => {
    if (!editing) {
      edit(live ? trip : { ...trip, departure: suggestedDeparture() });
      setEditing(true);
    }
  };
  return (
    <>
      <button
        className="mobile-route glass"
        onClick={() => show(!open)}
        aria-label="Trip and routes"
      >
        {open ? <X /> : <RoutesIcon />}
      </button>
      {!open && (
        <div className="mobile-plan">
          <span className="mode-label glass">
            {live ? "Live trip" : "Sample trip"}
          </span>
          {live ? (
            <span className="glass mobile-notice">
              Truck restrictions excluded
            </span>
          ) : (
            <button form="trip-form" className="primary" disabled={busy}>
              Plan live trip
            </button>
          )}
        </div>
      )}
      <aside className={"glass sidebar " + (open ? "open" : "")}>
        <form
          id="trip-form"
          className="panel inputs"
          onSubmit={async (e) => {
            e.preventDefault();
            show(true);
            const next = editing
              ? draft
              : live
                ? trip
                : { ...trip, departure: suggestedDeparture() };
            if (
              await plan(
                { ...next, load: trip.load, interval: trip.interval },
                true,
              )
            ) {
              setEditing(false);
              show(false);
            }
          }}
        >
          {(["origin", "destination"] as const).map((key) => (
            <label key={key} className="field">
              <span className="ring-dot" />
              <input
                aria-label={key}
                required
                maxLength={180}
                value={(editing ? draft : trip)[key]}
                onFocus={start}
                onChange={(e) => edit({ ...draft, [key]: e.target.value })}
              />
            </label>
          ))}
          <div className="field date">
            <CalendarDays />
            {editing ? (
              <input
                required
                aria-label="Departure local date and time"
                type="datetime-local"
                value={draft.departure}
                onChange={(e) => edit({ ...draft, departure: e.target.value })}
              />
            ) : (
              <button
                type="button"
                onClick={start}
                title="Edit departure and plan a live trip"
              >
                {departure}
              </button>
            )}
          </div>
          <div className="load">
            <label>
              <Weight />
              Load Weight:&nbsp;
              <input
                aria-label="Load weight in pounds"
                inputMode="numeric"
                value={weight ?? trip.load.toLocaleString("en-US")}
                style={{
                  width:
                    (weight ?? trip.load.toLocaleString("en-US")).length *
                      0.55 +
                    0.1 +
                    "em",
                }}
                onFocus={(e) => {
                  setWeight(e.target.value);
                  e.target.select();
                }}
                onChange={(e) =>
                  setWeight(e.target.value.replace(/\D/g, "").slice(0, 7))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                onBlur={() => setLoad(Number(weight?.replace(/\D/g, "")))}
              />{" "}
              lb
            </label>
            <div className="chips">
              {[24000, 35000, 42500].map((w, i) => (
                <button
                  type="button"
                  key={w}
                  disabled={busy}
                  aria-pressed={
                    i === (trip.load <= 30000 ? 0 : trip.load <= 40000 ? 1 : 2)
                  }
                  onClick={() => setLoad(w)}
                >
                  <Check />
                  {["<30k lb", "30k–40k lb", ">40k lb"][i]}
                </button>
              ))}
            </div>
          </div>
          <div className="actions">
            <span className="mode-label">
              {live ? "Live trip" : "Sample trip"}
            </span>
            <div className="action-buttons">
              {editing && (
                <button type="button" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              )}
              <button
                className="primary"
                disabled={busy}
                title={
                  !live && !editing ? "Depart one hour from now" : undefined
                }
              >
                Plan live trip
              </button>
            </div>
          </div>
          {(live || editing) && (
            <p className="notice">
              Standard driving routes. Truck restrictions are excluded.
            </p>
          )}
        </form>
        {busy && <p role="status">Checking routes and weather…</p>}
        {error && (
          <p role="alert">
            {error} <button onClick={start}>Edit trip</button>
          </p>
        )}
        <section className="options">
          {routes.map((r) => {
            const blocked = r.is_disqualified;
            const severe = Math.round(r.counts[3]);
            const high = Math.round(r.counts[2]);
            const offending = r.checks.find((c) => c.risk === 4);
            // The mockup uses illustrative bar widths. Live bars always use measured mileage.
            const parts =
              !live && r.id === 1
                ? [460, 60, 0, 0, 0]
                : !live && r.id === 2 && severe
                  ? [123, 125, 144, 93, 0]
                  : r.counts;
            return (
              <button
                key={r.id}
                aria-pressed={r.id === selected}
                onClick={() => {
                  choose(r.id);
                  show(false);
                }}
                className={"panel option " + (blocked ? "blocked" : "")}
              >
                {r.recommended && (
                  <div className="recommended">
                    <Star /> Recommended • Fewest Severe Miles
                  </div>
                )}
                <h2>
                  Route {r.id}: {r.name}
                </h2>
                {blocked ? (
                  <>
                    <div className="warning">
                      <CircleMinus />{" "}
                      <span>
                        NO TRAVEL —{" "}
                        {offending
                          ? "Mile " + Math.round(offending.mile)
                          : "48 mph Crosswind"}
                        <br />
                        {offending
                          ? offending.escalation_reason ||
                            "Weather limit exceeded"
                          : "Exceeds Load Limit at Mi 125"}
                      </span>
                    </div>
                    <div className="stripe" />
                  </>
                ) : (
                  <>
                    <div className="detail">
                      {duration(r.duration)} ({Math.round(r.miles)} mi)
                      {(live || r.recommended) &&
                        " • Arrives " +
                          arrivalTime(displayedDeparture, r.duration)}
                    </div>
                    <div className="bar">
                      {(r.id === 1 && !live
                        ? [0, 1, 2, 3, 4]
                        : [3, 2, 1, 0, 4]
                      ).map(
                        (i) =>
                          parts[i] > 0 && (
                            <i
                              key={i}
                              style={{
                                flexGrow: parts[i],
                                background: palette[i],
                              }}
                              title={levels[i] + " · " + r.counts[i] + " mi"}
                            />
                          ),
                      )}
                    </div>
                    <div className="stats">
                      {severe} mi Severe • {high} mi High • Avg:{" "}
                      {levels[Math.round(r.avg)]}
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </section>
        {live && routes.length < 3 && (
          <p>
            Only {routes.length} distinct route{routes.length > 1 ? "s" : ""}{" "}
            available.
          </p>
        )}
        {live && (
          <button className="back" onClick={reset}>
            Return to sample trip
          </button>
        )}
      </aside>
    </>
  );
}
