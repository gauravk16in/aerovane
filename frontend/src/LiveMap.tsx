import { useState, useMemo, useRef, useEffect } from "react";
import Map, { Layer, Source, Marker, type MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  along,
  bbox,
  length,
  lineString,
  featureCollection,
  point,
} from "@turf/turf";
import { Truck } from "lucide-react";
import { baseMap, palette, type Route, type Check } from "./theme";
import { Popup } from "./Popup";

import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(workerUrl);
function weather(c: Check, h: number, load: number) {
  const [w, r, s] = c.forecast[Math.round(h)];
  const wind =
    w >= 55 || (w >= 45 && load > 30000)
      ? 4
      : w >= 45 || (w >= 35 && load > 40000)
        ? 3
        : w >= 35
          ? 2
          : w >= 25
            ? 1
            : 0;
  return Math.max(
    wind,
    r > 1 ? 4 : r >= 0.5 ? 3 : r >= 0.25 ? 2 : r >= 0.1 ? 1 : 0,
    s > 3 ? 4 : s >= 2 ? 3 : s >= 1 ? 2 : s >= 0.5 ? 1 : 0,
  );
}
interface Props {
  routes: Route[];
  selected: number;
  choose: (id: number) => void;
  hour: number;
  dark: boolean;
  load: number;
}
export default function LiveMap({
  routes,
  selected,
  choose,
  hour,
  dark,
  load,
}: Props) {
  const map = useRef<MapRef>(null);
  const [focus, set] = useState<{ c: Check; i: number } | null>(null);
  const [failed, flag] = useState(false);
  const route = routes.find((r) => r.id === selected)!;
  const lines = useMemo(
    () => routes.map((r) => lineString(r.line, { id: r.id })),
    [routes],
  );
  const bounds = useMemo(
    () =>
      bbox(featureCollection(lines)).slice(0, 4) as [
        number,
        number,
        number,
        number,
      ],
    [lines],
  );
  const line = lines[routes.indexOf(route)];
  const distance = useMemo(() => length(line), [line]);
  const t = Math.min(1, (hour * 60) / route.duration);
  const [x, y] = along(line, distance * t).geometry.coordinates;
  const frame = Math.round(hour);
  const data = useMemo(
    () =>
      featureCollection(
        routes.flatMap((r) =>
          r.checks.map((c) => point(c.loc, { risk: weather(c, frame, load) })),
        ),
      ),
    [routes, frame, load],
  );
  function fit() {
    const el = map.current?.getContainer();
    if (!el) return;
    const mobile = innerWidth <= 760;
    map.current?.fitBounds(bounds, {
      padding: {
        left: mobile ? 34 : 390,
        right: mobile ? 34 : 115,
        top: mobile ? 212 : 254,
        bottom: mobile ? 180 : 170,
      },
      duration: 0,
    });
  }
  useEffect(() => {
    set(null);
    fit();
  }, [routes]);
  useEffect(() => {
    set(null);
  }, [selected]);
  useEffect(() => {
    const current = map.current;
    if (!current) return;
    for (const id of ["edge" + selected, "road" + selected]) {
      if (current.getLayer(id)) current.moveLayer(id);
    }
  }, [selected, routes]);
  return (
    <>
      <Map
        mapLib={maplibregl}
        ref={map}
        mapStyle={baseMap(dark)}
        onLoad={fit}
        onResize={fit}
        onError={() => flag(true)}
        interactiveLayerIds={routes.map((r) => "road" + r.id)}
        onClick={(e) => {
          set(null);
          const id = e.features?.[0]?.properties?.id;
          if (id) choose(+id);
        }}
      >
        <Source id="forecast" type="geojson" data={data}>
          <Layer
            id="heat"
            type="heatmap"
            paint={{
              "heatmap-weight": [
                "interpolate",
                ["linear"],
                ["get", "risk"],
                0,
                0.12,
                4,
                1,
              ],
              "heatmap-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                3,
                34,
                9,
                110,
              ],
              "heatmap-opacity": 0.66,
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0,
                "rgba(82,170,229,0)",
                0.08,
                "#62b4ea",
                0.24,
                "#49c380",
                0.44,
                "#ffdf57",
                0.68,
                "#f69636",
                1,
                "#df4243",
              ],
            }}
          />
        </Source>
        {lines
          .slice()
          .sort(
            (a, b) =>
              Number(a.properties.id === selected) -
              Number(b.properties.id === selected),
          )
          .map((l) => {
            const id = l.properties.id,
              active = id === selected,
              blocked = routes.find((r) => r.id === id)!.is_disqualified;
            return (
              <Source key={id} id={"line" + id} type="geojson" data={l}>
                <Layer
                  id={"edge" + id}
                  type="line"
                  paint={{
                    "line-color": blocked ? "#241214" : "#183454",
                    "line-width": active ? 9 : 6,
                  }}
                />
                <Layer
                  id={"road" + id}
                  type="line"
                  layout={{ "line-join": "round" }}
                  paint={{
                    "line-color": blocked
                      ? "#ef5050"
                      : active
                        ? "#459dfd"
                        : "#a4b8cb",
                    "line-width": active ? 6 : 3.5,
                    "line-dasharray": blocked ? [2, 2] : [1, 0],
                  }}
                />
              </Source>
            );
          })}
        {route.checks.map((c, i) => (
          <Marker
            key={i}
            longitude={c.loc[0]}
            latitude={c.loc[1]}
            onClick={(e) => {
              e.originalEvent.stopPropagation();
              set({ c, i });
              map.current?.easeTo({ center: c.loc, offset: [0, 60] });
            }}
          >
            <button
              aria-label={"Checkpoint " + i}
              className={
                "node " + (Math.abs(c.mile - route.miles * t) < 4 ? "near" : "")
              }
              style={{ background: palette[c.risk] }}
            >
              {i === 0 ? "A" : i === route.checks.length - 1 ? "B" : ""}
            </button>
          </Marker>
        ))}
        <Marker longitude={x} latitude={y} style={{ pointerEvents: "none" }}>
          <Truck className="vehicle" />
        </Marker>
        {focus && (
          <Marker
            longitude={focus.c.loc[0]}
            latitude={focus.c.loc[1]}
            anchor="bottom"
            offset={[47, -24]}
          >
            <Popup check={focus.c} index={focus.i} close={() => set(null)} />
          </Marker>
        )}
      </Map>
      {failed && (
        <div role="alert" className="glass map-error">
          Some map tiles could not load.
        </div>
      )}
    </>
  );
}
