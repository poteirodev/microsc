import { circuit } from "./motion.mjs";
import { useLayoutEffect } from "react";
import { type Bus } from "./model";
import { useMicro } from "./App";
import React, { useRef, useState, useEffect, useMemo } from "react";
import {
  Layers,
  ChevronDown,
  Plus,
  Minus,
  Scan,
  Check,
  BusFront,
  Flag,
  MapPinned,
  RefreshCw,
} from "lucide-react";
import { color, type Line, type Stop } from "./model";
import {
  loadCity,
  draw,
  routeGeometry,
  pixel,
  bounds,
  type XY,
  type MapData,
  type View,
} from "./Cartography";

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(n, hi));
function clampView(v: View, w: number, h: number): View {
  const k = v.scale;
  return {
    x: clamp(v.x, w - 23600 * k, 26500 * k),
    y: clamp(v.y, h - 27100 * k, 28600 * k),
    scale: k,
  };
}
function arrowheads(points: XY[], v: View) {
  const marks: XY[] = [];
  let traveled = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = pixel(points[i - 1], v),
      [a, b] = pixel(points[i], v),
      len = Math.hypot(x - a, y - b);
    traveled += len;
    if (len >= 14 && traveled > 82) {
      const direction = Math.atan2(b - y, a - x);
      const mid = [(x + a) / 2, (y + b) / 2];
      const left: XY = [
        mid[0] - 4 * Math.cos(direction) - 3 * Math.sin(direction),
        mid[1] - 4 * Math.sin(direction) + 3 * Math.cos(direction),
      ];
      const right: XY = [
        mid[0] - 4 * Math.cos(direction) + 3 * Math.sin(direction),
        mid[1] - 4 * Math.sin(direction) - 3 * Math.cos(direction),
      ];
      marks.push(
        left,
        [mid[0] + Math.cos(direction), mid[1] + Math.sin(direction)],
        right,
      );
      traveled = 0;
    }
  }
  return marks
    .map(
      ([a, b], i) =>
        (i % 3 === 0 ? "M" : "L") + a.toFixed(1) + "," + b.toFixed(1),
    )
    .join(" ");
}

type Props = {
  line: Line;
  reverse: boolean;
  lines: Line[];
  showStop: (s: Stop) => void;
};
export default function MapView(props: Props) {
  const [city, loaded] = useState<MapData>(),
    [bad, failed] = useState(false),
    [retry, update] = useState(0);
  useEffect(() => {
    let open = true;
    failed(false);
    loadCity()
      .then((m) => {
        if (open) loaded(m);
      })
      .catch(() => {
        if (open) failed(true);
      });
    return () => {
      open = false;
    };
  }, [retry]);
  if (!city)
    return (
      <div className="canvas mapLoading" role="status">
        <MapPinned />
        {bad
          ? "No se pudo cargar el mapa."
          : "Cargando Santa Cruz de la Sierra…"}
        {bad && (
          <button className="lightBtn" onClick={() => update(retry + 1)}>
            <RefreshCw size={17} />
            Reintentar
          </button>
        )}
      </div>
    );
  return <CityView {...props} city={city} />;
}

function CityView({
  city,
  line,
  lines,
  reverse,
  showStop,
}: Props & { city: MapData }) {
  const container = useRef<HTMLDivElement>(null),
    base = useRef<HTMLCanvasElement>(null);
  const [mode, switchMode] = useState<"line" | "all" | "city">("line");
  const [menu, setMenu] = useState(false);
  const [custom, setCustom] = useState<View | null>(null);
  const [size, resize] = useState([0, 0]);
  const [w, h] = size,
    small = w < 610;
  const pointers = useRef(new Map<number, XY>());
  const stops = reverse ? line.vuelta : line.ida;
  const known = !!line.shape || stops.every((s) => city.points[s.id]);
  const { pins, points: path } = useMemo(
    () =>
      routeGeometry(
        city,
        stops.map((s) => s.id),
        line.shape?.[reverse ? "vuelta" : "ida"],
      ),
    [city, stops, line.shape, reverse],
  );
  const others = useMemo(
    () =>
      mode === "all"
        ? lines
            .filter((l) => l.id !== line.id)
            .map((l) => ({
              id: l.id,
              stroke: color(l),
              points: routeGeometry(
                city,
                (reverse ? l.vuelta : l.ida).map((s) => s.id),
                l.shape?.[reverse ? "vuelta" : "ida"],
              ).points,
            }))
        : [],
    [mode, lines, line.id, city, reverse],
  );
  const minZoom = Math.max(0.009, w / 50000, (h + 230) / 54000),
    maxZoom = 1.75;
  const scene: XY[] =
    mode === "city" || !path.length
      ? [
          [-6200, -6300],
          [6350, 6400],
        ]
      : mode === "all"
        ? [...path, ...others.flatMap((l) => l.points)]
        : path;
  const [west, north, east, south] = bounds(scene),
    padX = small ? 70 : Math.min(152, w * 0.16);
  const top = mode === "line" ? (small ? (h < 360 ? 106 : 122) : 119) : 80,
    bottom = mode === "line" ? (small ? (h < 360 ? 84 : 100) : 99) : 50;
  const fit = clamp(
    Math.min(
      (w - 2 * padX) / Math.max(50, east - west),
      Math.max(75, h - top - bottom) / Math.max(50, south - north),
    ),
    minZoom,
    1.05,
  );
  const initial = {
    x: w / 2 - ((west + east) / 2) * fit,
    y: (h + top - bottom) / 2 - ((north + south) / 2) * fit,
    scale: fit,
  };
  const { data } = useMicro();
  const current = clampView(custom || initial, w, h);
  const { x, y, scale } = current;
  const screen = (p: XY) => pixel(p, current);
  const locations = pins.map(screen);
  const coords = (list: XY[]) =>
    list
      .map((p) => {
        const [u, v] = screen(p);
        return u.toFixed(1) + "," + v.toFixed(1);
      })
      .join(" ");
  useEffect(() => {
    const el = container.current!,
      pane = el.parentElement!,
      card = pane.querySelector(".summary") as HTMLElement;
    const measure = () => {
      const width = pane.clientWidth,
        height = card.offsetTop - 8;
      if (width > 0 && height > 100) {
        resize((prev) =>
          prev[0] === width && prev[1] === height ? prev : [width, height],
        );
        setCustom(null);
      }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(pane);
    ro.observe(card);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    setCustom(null);
    setMenu(false);
  }, [line.id, reverse]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (base.current && w && h)
        draw(base.current, city, { x, y, scale }, h, pins);
    });
    return () => cancelAnimationFrame(id);
  }, [city, w, h, x, y, scale, pins]);
  function zoom(
    ratio: number,
    anchor: XY = [w / 2, h / 2],
    delta: XY = [0, 0],
  ) {
    setCustom((old) => {
      const v = old || current,
        k = clamp(v.scale * ratio, minZoom, maxZoom);
      return clampView(
        {
          scale: k,
          x: anchor[0] + ((v.x - anchor[0]) * k) / v.scale + delta[0],
          y: anchor[1] + ((v.y - anchor[1]) * k) / v.scale + delta[1],
        },
        w,
        h,
      );
    });
  }
  function coordinate(
    e: React.PointerEvent<HTMLDivElement> | React.WheelEvent<HTMLDivElement>,
  ): XY {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  }
  function drag(e: React.PointerEvent<HTMLDivElement>) {
    const pts = pointers.current,
      old = pts.get(e.pointerId);
    if (!old) return;
    const pt = coordinate(e),
      other = Array.from(pts.entries()).find(([id]) => id !== e.pointerId)?.[1];
    pts.set(e.pointerId, pt);
    if (other) {
      const dist = (p: XY) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      zoom(
        dist(pt) / Math.max(1, dist(old)),
        [(old[0] + other[0]) / 2, (old[1] + other[1]) / 2],
        [(pt[0] - old[0]) / 2, (pt[1] - old[1]) / 2],
      );
    } else zoom(1, old, [pt[0] - old[0], pt[1] - old[1]]);
  }
  function change(next: typeof mode) {
    switchMode(next);
    setCustom(null);
    setMenu(false);
  }
  const options = [
    ["line", "Línea seleccionada"],
    ["all", "Todas las líneas"],
    ["city", "Ver toda la ciudad"],
  ] as const;
  const unit =
    [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
      .filter((n) => n * scale < (small ? 68 : 88))
      .at(-1) || 10;
  const showNames = mode === "line" || scale > 0.13;
  // Reservar el espacio de los extremos antes de colocar nombres intermedios.
  const boxes: number[][] = [];
  const labels = new Map<number, { low: boolean; shift: number }>();
  const lastIndex = stops.length - 1;
  for (const i of [0, lastIndex, ...stops.slice(1, -1).map((_, k) => k + 1)]) {
    const end = i === 0 || i === lastIndex;
    if (!end && (mode !== "line" || (small && scale < 0.24))) continue;
    const [a, b] = locations[i];
    if (a < 0 || b < 0 || a > w || b > h) continue;
    const natural =
      stops[i].name.length * (small ? 7.6 : 8.6) + (end ? 57 : 31);
    const width = Math.min(natural, small ? 163 : 192);
    const height = (end ? 43 : 35) + (natural > width ? 17 : 0);
    const center = clamp(a, width / 2 + 6, w - width / 2 - 6);
    const left = center - width / 2,
      right = center + width / 2;
    for (const low of [b > h * 0.56, b <= h * 0.56]) {
      const gap = end ? 23 : 18,
        top = low ? b + gap : b - gap - height,
        bottom = top + height;
      if (
        !end &&
        (top < 60 || bottom > h - 30 || (right > w - 67 && top < 202))
      )
        continue;
      if (
        locations.some(
          ([x, y], j) =>
            j !== i &&
            x > left - 16 &&
            x < right + 16 &&
            y > top - 16 &&
            y < bottom + 16,
        )
      )
        continue;
      if (
        boxes.some(
          ([l, t, r, d]) =>
            left < r + 8 && right > l - 8 && bottom > t - 6 && top < d + 6,
        )
      )
        continue;
      boxes.push([left, top, right, bottom]);
      labels.set(i, { low, shift: center - a });
      break;
    }
    if (end && !labels.has(i))
      labels.set(i, { low: b > h * 0.56, shift: center - a });
  }
  return (
    <div
      className="canvas cityMap"
      ref={container}
      style={{ height: h || undefined, bottom: h ? "auto" : undefined }}
      aria-label={"Mapa de Santa Cruz de la Sierra · Línea " + line.num}
    >
      <div
        className="pannable"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          setMenu(false);
          pointers.current.set(e.pointerId, coordinate(e));
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={drag}
        onPointerUp={(e) => pointers.current.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
        onLostPointerCapture={(e) => pointers.current.delete(e.pointerId)}
        onWheel={(e) => {
          if (!e.ctrlKey && Math.abs(e.deltaY) > 1)
            zoom(
              Math.exp(-clamp(e.deltaY, -220, 220) * 0.00185),
              coordinate(e),
            );
        }}
      >
        <canvas ref={base} className="streets" aria-hidden="true" />
        {w > 0 && (
          <>
            <svg className="paths" width={w} height={h} aria-hidden="true">
              {others.map((l) => (
                <polyline
                  key={l.id}
                  points={coords(l.points)}
                  fill="none"
                  stroke={l.stroke}
                  opacity=".87"
                  strokeWidth="4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                <polyline
                  points={coords(path)}
                  stroke="#fff"
                  strokeWidth={small ? 8 : 10}
                  style={{ filter: "drop-shadow(0 2px 2px #52112530)" }}
                />
                <polyline
                  points={coords(path)}
                  stroke={color(line)}
                  strokeWidth={small ? 5 : 6.5}
                />
                <path
                  d={arrowheads(path, current)}
                  stroke="white"
                  strokeWidth="2"
                />
              </g>
            </svg>
            {data.buses
              .filter(
                (b) => b.live.pos && (mode !== "line" || b.line === line.id),
              )
              .map((b) => (
                <Vehicle
                  city={city}
                  line={data.lines.find((l) => l.id === b.line)!}
                  key={b.id}
                  bus={b}
                  view={current}
                />
              ))}
            {known &&
              stops.map((s, i) => {
                const first = i === 0,
                  last = i === stops.length - 1,
                  end = first || last;
                const [a, b] = locations[i],
                  Icon = last ? Flag : BusFront;
                const distance = Math.min(
                  ...locations.map(([u, v], j) =>
                    j === i ? Infinity : Math.hypot(a - u, b - v),
                  ),
                );
                const close = distance < (small ? 92 : 102);
                const numbered = !end && distance >= 26;
                if (
                  (!end && close && mode !== "line") ||
                  a < -20 ||
                  b < -20 ||
                  b > h ||
                  a > w + 20
                )
                  return null;
                const label = labels.get(i);
                const low = label?.low;
                const shift = label?.shift ?? 0;
                return (
                  <button
                    key={s.id}
                    className={[
                      "point",
                      end ? "endPoint" : numbered ? "numbered" : "dense",
                      low ? "low" : "high",
                      first ? "first" : "",
                      last ? "last" : "",
                    ].join(" ")}
                    onClick={() => showStop(s)}
                    aria-label={"Parada " + (i + 1) + ", " + s.name}
                    style={{ left: a, top: b, color: color(line) }}
                    title={s.name}
                  >
                    <span className="node">{numbered ? i + 1 : null}</span>
                    {label && showNames && (
                      <span
                        className="mapLabel"
                        style={{ transform: "translateX(" + shift + "px)" }}
                      >
                        {end && (
                          <Icon
                            size={16}
                            strokeWidth={2.3}
                            fill={last ? "currentColor" : "none"}
                          />
                        )}
                        <span>{s.name}</span>
                      </span>
                    )}
                  </button>
                );
              })}
          </>
        )}
      </div>
      <div className="layerMenu">
        <button
          className="float mapType"
          aria-label="Capas del mapa"
          onClick={() => setMenu(!menu)}
          aria-expanded={menu}
        >
          <Layers size={18} />
          <span>
            {mode === "line"
              ? "Santa Cruz de la Sierra"
              : mode === "all"
                ? "Todas las líneas"
                : "Vista de ciudad"}
          </span>
          <ChevronDown size={15} />
        </button>
        {menu && (
          <div className="popup">
            {options.map(([key, label]) => (
              <button key={key} onClick={() => change(key)}>
                {label}
                {mode === key && <Check size={17} />}
              </button>
            ))}
            <small>
              Las rutas del piloto se calcularon sobre calles reales. No son
              recorridos oficiales.
            </small>
          </div>
        )}
      </div>
      <div className="zoom">
        <div className="float">
          <button
            title="Acercar"
            onClick={() => zoom(1.45)}
            disabled={scale >= maxZoom}
          >
            <Plus />
          </button>
          <button
            title="Alejar"
            onClick={() => zoom(1 / 1.45)}
            disabled={scale <= minZoom}
          >
            <Minus />
          </button>
        </div>
        <button
          className="float"
          title="Centrar recorrido"
          onClick={() => change("line")}
        >
          <Scan />
        </button>
      </div>
      <div className="credits">
        <span className="scaleBar" style={{ width: unit * scale }}>
          {unit >= 1000 ? unit / 1000 + " km" : unit + " m"}
        </span>
        <span className="legend">
          {path.length ? "Recorrido de ejemplo" : "Sin trazado disponible"}{" "}
          <span>·</span>{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap
          </a>
        </span>
      </div>
    </div>
  );
}

// La cámara se aplica en el mismo fotograma. Sólo avanza el vehículo.
function Vehicle({
  bus,
  view,
  city,
  line,
}: {
  bus: Bus;
  view: View;
  city: MapData;
  line: Line;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const camera = useRef(view);
  const { pos, phase, received, simulated, dir, waiting, here } = bus.live;
  const untilStop = bus.live.support?.untilStop;
  const free = bus.live.free - (bus.live.support?.count ?? 0);
  const routeKey = JSON.stringify([
    line.shape?.via,
    line.ida.map((s) => s.id),
    line.vuelta.map((s) => s.id),
  ]);
  const sample = useMemo(
    () => (simulated ? circuit(city, line) : null),
    [city, routeKey, simulated],
  );
  const label = useRef<HTMLSpanElement>(null);
  const paint = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    camera.current = view;
    paint.current();
  }, [view]);
  useLayoutEffect(() => {
    const el = marker.current;
    if (!el || !pos) return;
    const start = received ?? performance.now();
    let frame = 0;
    const update = () => {
      let p = pos;
      if (label.current && phase === undefined)
        label.current.textContent = waiting
          ? " · En espera"
          : here
            ? " · Parada"
            : "";
      if (sample && phase !== undefined) {
        const state = sample(
          phase +
            Math.min(
              Math.max(0, performance.now() - start),
              untilStop ?? Infinity,
            ) /
              1000,
        );
        if (state) {
          p = state.pos as XY;
          const text = state.here ? " · Parada" : "";
          if (label.current && label.current.textContent !== text)
            label.current.textContent = text;
          el.style.marginTop = state.reverse ? "38px" : "0px";
        }
      }
      const [x, y] = pixel(p, camera.current);
      el.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    };
    paint.current = update;
    const tick = () => {
      update();
      if (sample && phase !== undefined) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [pos, phase, received, sample, waiting, here, untilStop]);
  return (
    <span
      ref={marker}
      className="moving"
      data-code={bus.code}
      style={{
        background: simulated ? "#761634" : "#086655",
        marginTop: dir === "vuelta" ? 38 : 0,
      }}
    >
      <BusFront size={15} />
      {simulated ? "SIM" : "GPS"} {bus.code} · {free || "Lleno"}
      <span ref={label}>
        {waiting ? " · En espera" : here ? " · Parada" : ""}
      </span>
    </span>
  );
}
