import { memo, useState, useRef, useLayoutEffect } from "react";
import { Star, CircleMinus } from "lucide-react";
import { palette, type Check, type Route, type Coord } from "./theme";
import { Popup } from "./Popup";

const southern =
  "M437 370 C434 390 453 382 460 402 S467 402 469 426 L485 443 C501 442 507 455 527 454 C535 454 534 462 548 475 L549 486 Q554 493 571 500 L593 518 Q607 535 606 548 Q607 578 623 581 L645 590 Q650 593 664 588 C682 580 696 595 710 584 L741 552 L760 547 C766 545 792 569 798 567 L821 562 C834 558 832 537 848 525 C866 507 875 513 910 503 C932 498 929 512 952 496 C969 486 979 496 997 486 C1008 484 1022 502 1034 495 Q1046 488 1056 507 Q1063 521 1068 504 C1074 491 1080 494 1093 488 C1106 482 1108 495 1118 482 C1127 471 1132 481 1141 479 Q1147 486 1167 485 C1174 484 1170 474 1195 478";
const central =
  "M484 342 Q493 354 493 375 Q511 391 514 404 C519 409 524 406 529 417 Q531 421 536 417 Q551 410 567 415 C582 423 588 415 604 420 L622 422 Q625 423 641 405 L671 403 Q677 402 694 384 C713 398 718 395 728 405 L758 418 L810 420 C821 417 833 435 842 436 Q852 445 862 445 L868 480 C870 489 885 492 890 505";
const northern =
  "M484 342 C510 323 486 313 501 303 C535 281 520 268 552 269 Q566 263 585 266 L620 256 L651 234 C662 231 672 234 690 231 C711 230 691 242 727 230 L757 214 C767 209 775 217 787 217 L823 222 C855 217 918 195 950 201 L987 207 C1016 209 1013 202 1033 216 L1069 243 L1095 257 C1121 265 1120 256 1122 278 C1123 292 1154 314 1165 332 C1179 348 1167 350 1181 363 Q1188 367 1187 389";
const paths = [southern, central, northern];
const Heat = memo(function Heat() {
  return (
    <svg viewBox="0 0 1344 756" preserveAspectRatio="none" className="heat">
      <defs>
        <filter id="radar" x="-25%" y="-25%" width="150%" height="150%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".028"
            numOctaves="4"
            seed="21"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="51"
            xChannelSelector="R"
            yChannelSelector="G"
          />
          <feGaussianBlur stdDeviation="4" />
        </filter>
        {["#50a9eb", "#4ec997", "#ffda55", "#ff943d", "#ed3837", "#bc2838"].map(
          (c, i) => (
            <radialGradient key={c} id={"heat" + i}>
              <stop stopColor={c} />
              <stop offset=".58" stopColor={c} stopOpacity=".77" />
              <stop offset="1" stopColor={c} stopOpacity="0" />
            </radialGradient>
          ),
        )}
      </defs>
      <g filter="url(#radar)">
        {[
          [0, 702, 397, 226, 207],
          [0, 863, 410, 191, 213],
          [0, 552, 354, 57, 144],
          [0, 742, 260, 143, 76],
          [1, 714, 350, 166, 155],
          [1, 890, 487, 150, 120],
          [1, 802, 551, 52, 74],
          [1, 662, 307, 114, 95],
          [2, 712, 355, 107, 135],
          [2, 826, 441, 103, 91],
          [2, 842, 511, 62, 63],
          [2, 728, 277, 60, 52],
          [2, 662, 257, 22, 18],
          [2, 801, 248, 18, 14],
          [2, 929, 452, 52, 43],
          [3, 925, 452, 30, 29],
          [4, 935, 448, 18, 22],
          [3, 749, 354, 68, 101],
          [3, 703, 386, 56, 63],
          [3, 852, 441, 53, 48],
          [4, 727, 282, 33, 28],
          [4, 751, 360, 54, 72],
          [5, 750, 376, 24, 32],
          [4, 795, 397, 52, 40],
          [4, 850, 438, 39, 36],
          [4, 709, 399, 26, 20],
        ].map(([i, cx, cy, rx, ry], n) => (
          <ellipse
            key={n}
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            fill={"url(#heat" + i + ")"}
          />
        ))}
      </g>
    </svg>
  );
});
type NodePoint = [number, number, number, number, number];
const pins: NodePoint[] = [
  [623, 581, 1, 1, 17],
  [798, 567, 1, 1, 12],
  [933, 504, 0, 1, 8],
  [997, 486, 0, 1, 6],
  [596, 419, 2, 2, 2],
  [641, 405, 2, 2, 3],
  [694, 384, 3, 2, 4],
  [786, 418, 3, 2, 5],
  [862, 445, 3, 2, 7],
];
const place = (x: number, y: number) => ({
  left: x / 13.44 + "%",
  top: y / 7.56 + "%",
});
interface Props {
  routes: Route[];
  selected: number;
  choose: (n: number) => void;
  hour: number;
  dark: boolean;
  interval: number;
  load: number;
}

function correction() {
  const ratio = innerHeight / 756 / (innerWidth / 1344);
  return " scale(" + (innerWidth <= 760 ? ratio * 0.49 : ratio) + " 1)";
}
function Terminal({
  x,
  y,
  label,
  dark,
  letter,
}: {
  x: number;
  y: number;
  label: string;
  dark: boolean;
  letter: string;
}) {
  return (
    <g
      className="terminal"
      transform={"translate(" + x + " " + y + ")" + correction()}
    >
      <path
        d="M0 0 C-3 -6 -12 -14 -12 -21 A12 12 0 0 1 12 -21 C12 -14 3 -6 0 0"
        fill={dark ? "white" : "#273647"}
        stroke={dark ? "#121517" : "white"}
      />
      {dark ? (
        <circle cy="-21" r="4.6" fill="#17191a" />
      ) : (
        <text y="-16" fill="white" fontSize="13" fontWeight="600">
          {letter}
        </text>
      )}
      <text
        x={innerWidth <= 760 ? (letter === "A" ? -22 : 45) : 0}
        y="20"
        fontSize="14"
        fontWeight="500"
        stroke={dark ? "#171719" : "#f8f7f2"}
        strokeWidth="3"
        paintOrder="stroke"
        fill="currentColor"
      >
        {label}
      </text>
    </g>
  );
}

export function SampleMap({
  routes,
  selected,
  choose,
  hour,
  dark,
  interval,
  load,
}: Props) {
  const [focus, pick] = useState<NodePoint | null>(pins[8]);
  const currentView = useRef({ interval, selected });
  useLayoutEffect(() => {
    if (
      interval !== currentView.current.interval ||
      selected !== currentView.current.selected
    )
      pick(null);
    currentView.current = { interval, selected };
  }, [interval, selected]);
  const path = useRef<SVGPathElement>(null);
  const [truck, move] = useState<Coord>([569, 500]);
  const [samples, setSamples] = useState<NodePoint[]>([]);
  const route = routes[selected - 1];
  useLayoutEffect(() => {
    const p = path.current!;
    const len = p.getTotalLength();
    const t = Math.min(1, (hour * 60) / route.duration);
    // The illustration's truck is farther along the first road at +3.5 h.
    const progress =
      selected === 1
        ? Math.min(
            (0.788 * t) / (210 / 465),
            0.788 + (0.212 * (t - 210 / 465)) / (1 - 210 / 465),
          )
        : t;
    const { x, y } = p.getPointAtLength(len * (1 - progress));
    move([x, y]);
  }, [hour, route.duration, selected]);
  useLayoutEffect(() => {
    const p = path.current!;
    const list: NodePoint[] = [];
    for (let mile = interval; mile < route.miles; mile += interval) {
      const { x, y } = p.getPointAtLength(
        p.getTotalLength() * (1 - mile / route.miles),
      );
      list.push([
        x,
        y,
        selected === 1
          ? x < 840
            ? 1
            : 0
          : selected === 2
            ? x < 680
              ? 2
              : 3
            : load > 30000
              ? 4
              : 3,
        selected,
        mile / interval,
      ]);
    }
    setSamples(list);
  }, [selected, interval, route.miles, load]);
  const nodes = interval === 25 && selected === 1 ? pins : samples;
  const active =
    focus && nodes.find((p) => p[3] === focus[3] && p[4] === focus[4]);
  const risk = (p: NodePoint) =>
    p[2] === 3 && p[3] === 2 && load <= 40000 ? 2 : p[2];
  const tier = active ? risk(active) : 0;
  const mile = active ? active[4] * interval : 0;
  const check: Check = {
    loc: [0, 0],
    mile,
    eta: new Date(
      new Date().setHours(
        dark ? 18 : 8,
        mile === 175 && active?.[3] === 2 ? 220 : Math.round(mile * 0.9),
      ),
    ).toISOString(),
    day: +!dark,
    risk: tier,
    wind: active?.[3] === 3 ? 48 : tier > 1 ? 41 : tier ? 27 : 14,
    direction: 315,
    rain: tier > 1 ? 0.35 : 0.04,
    snow: 0,
    visibility: dark ? 1.2 : 4.5,
    escalation_reason:
      (tier === 3 && load > 40000) || tier === 4 ? "Load escalated" : "",
    forecast: [],
  };
  const delta = hour - 3.5;
  return (
    <div
      className="sample-map"
      role="region"
      aria-label="Illustrated sample trip with simulated weather"
      onClick={() => pick(null)}
    >
      <div
        className="storm"
        style={{
          transform:
            "translate(" +
            Math.sin(delta / 8) * 12 +
            "%, " +
            Math.sin(delta / 5) * 6 +
            "%) scale(" +
            (1 + Math.sin(delta / 7) * 0.12) +
            ")",
          opacity: 1 - Math.sin(delta / 6) ** 2 * 0.4,
        }}
      >
        <Heat />
      </div>
      <svg
        className="roads"
        viewBox="0 0 1344 756"
        preserveAspectRatio="none"
        textAnchor="middle"
      >
        <defs>
          <linearGradient id="central">
            <stop stopColor="#9cce58" />
            <stop offset=".1" stopColor="#f09432" />
            <stop offset=".35" stopColor="#f59a31" />
            <stop offset=".46" stopColor="#f7ce49" />
            <stop offset=".52" stopColor="#eb4641" />
            <stop offset=".9" stopColor="#de4140" />
            <stop offset=".95" stopColor="#f5d250" />
          </linearGradient>
        </defs>
        <g className="air" fill="none" stroke="currentColor" strokeWidth="1.5">
          {[
            "M542 275q15 11 16 21",
            "M554 305q8 16 6 26",
            "M582 305q0 -16 21 -34",
            "M554 378q8 10 20 17",
            "M576 477q27 5 46 -6",
            "M611 379q0 11 10 20",
            "M645 439q-3 8 -11 13",
            "M683 504q0 11 -11 31",
            "M688 466q-2 25 22 42",
            "M725 475q14 11 32 13",
            "M762 264q3 -15 19 -23",
            "M772 502l4 -5",
          ].map((d) => (
            <path d={d} key={d} />
          ))}
        </g>
        <path ref={path} d={paths[selected - 1]} fill="none" />
        {[3, 2, 1].map((id) => {
          const active = id === selected,
            blocked = routes[id - 1].is_disqualified;
          return (
            <g
              key={id}
              className={"route-path " + (active ? "chosen" : "")}
              onClick={(e) => {
                e.stopPropagation();
                choose(id);
                pick(null);
              }}
              strokeLinejoin="round"
              fill="none"
            >
              <path
                d={paths[id - 1]}
                stroke={
                  active && !blocked
                    ? "#133963"
                    : blocked
                      ? "#25181a"
                      : "#44291f"
                }
                strokeWidth={active ? 9 : 7}
              />
              <path
                d={paths[id - 1]}
                stroke={
                  blocked
                    ? "#b34a46"
                    : active
                      ? dark
                        ? "#5eaaff"
                        : "#4199fc"
                      : id === 2
                        ? "url(#central)"
                        : "#8593a4"
                }
                strokeWidth={active ? 5.8 : blocked ? 2.8 : 4.3}
                strokeDasharray={blocked ? "8 7" : undefined}
              />
              <path d={paths[id - 1]} stroke="transparent" strokeWidth="16" />
            </g>
          );
        })}
        {nodes.map((p) => {
          const [x, y, , id, i] = p,
            numbered = id === 2 && interval === 25;
          const here = active === p;
          return (
            <g
              role="button"
              aria-label={"Route " + id + ", checkpoint " + i}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") pick(p);
              }}
              key={id + "-" + i}
              transform={"translate(" + x + " " + y + ")" + correction()}
              className="point"
              onClick={(e) => {
                e.stopPropagation();
                pick(here ? null : p);
              }}
            >
              {Math.hypot(truck[0] - x, truck[1] - y) < 32 && (
                <circle className="ping" r="13" fill={palette[risk(p)]} />
              )}
              {here ? (
                <>
                  <path
                    d="M0 1C-4 -5 -12 -13 -12 -21A12 12 0 1 1 12 -21C12 -13 4 -5 0 1"
                    fill={palette[tier]}
                    stroke="#32171a"
                    strokeWidth="1.6"
                  />
                  <circle r="5" cy="-21" fill="#30151c" />
                </>
              ) : (
                <>
                  <circle
                    r={numbered ? 10 : interval === 10 ? 5 : 8}
                    fill={palette[risk(p)]}
                    stroke={numbered ? "#713d29" : "#143344"}
                    strokeWidth="1.7"
                  />
                  {numbered && (
                    <>
                      <circle r="9" stroke="white" fill="none" />
                      <text fill="white" fontSize="12" fontWeight="600" y="4">
                        {i}
                      </text>
                    </>
                  )}
                </>
              )}
              <circle r={interval === 10 ? 5 : 11} fill="transparent" />
            </g>
          );
        })}
        <Terminal
          x={433}
          y={342}
          dark={dark}
          label="Salt Lake Terminal"
          letter="B"
        />
        <Terminal x={1198} y={482} dark={dark} label="Denver Hub" letter="A" />
        <g
          transform={
            "translate(" + truck.join(" ") + ")" + correction() + " rotate(32)"
          }
          fill="white"
          stroke="#15273c"
          strokeWidth="1.5"
          strokeLinejoin="round"
          pointerEvents="none"
        >
          <rect x="-16" y="-10" width="23" height="16" rx="2" />
          <path d="M7 -6H13L17 -1V6H7Z" />
          <path d="M11 -4H13L15 0H11Z" fill="#9fbbd1" />
          {[-12, -8, 13].map((x) => (
            <circle cx={x} cy="7" r="2.5" key={x} />
          ))}
        </g>
      </svg>
      <button
        className="map-caption danger"
        style={place(657, 171)}
        onClick={() => choose(3)}
      >
        <CircleMinus />
        <b>{load > 30000 ? "NO TRAVEL" : "SEVERE"}</b> • 48 mph Wind{" "}
        {load > 30000 && "(>30k lb Load)"}
      </button>
      <button
        className="map-caption alternate"
        style={place(524, 328)}
        onClick={() => choose(2)}
      >
        Route 2 • 7h 10m • {routes[1].counts[3]} Severe Mi
      </button>
      <button
        className="map-caption favorite"
        style={place(851, 535)}
        onClick={() => choose(1)}
      >
        <Star /> Route 1 • 7h 45m • 0 Severe Mi
      </button>
      {active && (
        <div
          className="anchor"
          style={place(
            Math.max(482, Math.min(1198, active[0])),
            active[1] - 53,
          )}
        >
          <Popup
            check={check}
            index={active[4]}
            close={() => pick(null)}
            demo
          />
        </div>
      )}
    </div>
  );
}
