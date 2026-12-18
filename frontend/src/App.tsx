import { useEffect, useState, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/roboto/index.css";
import "./style.css";
import { RouteSidebar } from "./RouteSidebar";
import { SampleMap } from "./SampleMap";
import { WindSpeedometerCard } from "./WindSpeedometerCard";
import { ForecastDock } from "./ForecastDock";
import { example, suggestedDeparture, type Route, type Trip } from "./theme";
const LiveMap = lazy(() => import("./LiveMap"));
const initial: Trip = {
  origin: "Denver, CO",
  destination: "Salt Lake City, UT",
  load: 42500,
  interval: 25,
  departure: suggestedDeparture(),
};
function scale() {
  return innerWidth <= 760 ? 1 : Math.min(innerWidth / 1344, innerHeight / 756);
}
function App() {
  const [dark, theme] = useState(
    () =>
      (new URLSearchParams(location.search).get("theme") ??
        localStorage.getItem("aerovane-mode")) === "dark",
  );
  const [viewport, resize] = useState(() => ({ zoom: scale() }));
  const [trip, setTrip] = useState(initial);
  const [live, setLive] = useState<Route[] | null>(null);
  const [selected, choose] = useState(1);
  const [hour, time] = useState(3.5);
  const [playing, play] = useState(
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [busy, loading] = useState(false);
  const [error, report] = useState("");
  const [intro, introduce] = useState(true);
  const routes = live ?? example(trip.load);
  const active = routes.find((r) => r.id === selected) ?? routes[0];
  const displayedDeparture = live
    ? trip.departure
    : trip.departure.slice(0, 11) + (dark ? "18:00" : "08:00");
  const toggle = () => {
    const name = dark ? "light" : "dark";
    localStorage.setItem("aerovane-mode", name);
    const url = new URL(location.href);
    if (url.searchParams.has("theme")) {
      url.searchParams.set("theme", name);
      history.replaceState(null, "", url);
    }
    theme(!dark);
  };
  useEffect(() => {
    const update = () => resize({ zoom: scale() });
    const key = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === "t" &&
        !(e.target instanceof HTMLInputElement) &&
        !e.ctrlKey &&
        !e.metaKey
      )
        toggle();
    };
    window.addEventListener("resize", update);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("keydown", key);
    };
  }, [dark]);
  useEffect(() => {
    if (!playing) return;
    let timer: number;
    const delay = window.setTimeout(
      () => {
        introduce(false);
        timer = window.setInterval(
          () => time((t) => Math.min(48, Math.round((t + 0.1) * 10) / 10)),
          180,
        );
      },
      intro ? 10000 : 0,
    );
    return () => {
      clearTimeout(delay);
      clearInterval(timer);
    };
  }, [playing, intro]);
  useEffect(() => {
    if (hour === 48) play(false);
  }, [hour]);
  function seek(n: number) {
    introduce(false);
    play(false);
    time(n);
  }
  async function plan(next: Trip, forceLive = false) {
    if (busy) return false;
    report("");
    if (!live && !forceLive) {
      setTrip(next);
      return true;
    }
    loading(true);
    try {
      const response = await fetch("/api/routes/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...next,
          departure: new Date(next.departure).toISOString(),
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Check your trip details.");
      if (!result.routes?.length) throw new Error("No routes found.");
      setTrip(next);
      setLive(result.routes);
      choose(result.routes[0].id);
      seek(0);
      return true;
    } catch (e) {
      report(
        e instanceof SyntaxError || e instanceof TypeError
          ? "Cannot reach the trip service."
          : (e as Error).message,
      );
      return false;
    } finally {
      loading(false);
    }
  }
  const mapProps = {
    routes,
    selected: active.id,
    choose,
    hour,
    dark,
    interval: trip.interval,
    load: trip.load,
  };
  return (
    <main className={dark ? "night" : "day"} style={viewport}>
      {live ? (
        <Suspense fallback={<p className="loading">Loading map…</p>}>
          <LiveMap {...mapProps} />
        </Suspense>
      ) : (
        <SampleMap {...mapProps} />
      )}
      <RouteSidebar
        {...mapProps}
        trip={trip}
        displayedDeparture={displayedDeparture}
        live={!!live}
        busy={busy}
        plan={plan}
        error={error}
        reset={() => {
          setLive(null);
          setTrip(initial);
          choose(1);
          seek(3.5);
          report("");
        }}
      />
      <WindSpeedometerCard
        {...mapProps}
        route={active}
        sample={(n) => {
          if (n !== trip.interval) plan({ ...trip, interval: n });
        }}
        toggle={toggle}
        busy={busy}
      />
      <ForecastDock
        hour={hour}
        playing={playing}
        play={() => {
          if (hour === 48) time(0);
          introduce(false);
          play(!playing);
        }}
        seek={seek}
        departure={displayedDeparture}
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
