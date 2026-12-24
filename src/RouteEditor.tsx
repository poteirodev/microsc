import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  useMemo,
  useImperativeHandle,
  type ReactNode,
  type Ref,
} from "react";
import {
  Check,
  ChevronUp,
  ChevronDown,
  LocateFixed,
  Plus,
  Minus,
  Trash2,
  Undo2,
  Route,
  MapPin,
} from "lucide-react";
import { type Line, type Stop } from "./model";
import {
  loadCity,
  draw,
  bounds,
  pixel,
  routeGeometry,
  type View,
  type MapData,
  type XY,
} from "./Cartography";
import { network, coordinates } from "./streets.mjs";
import { Select } from "./ui";
type RoadNet = ReturnType<typeof network>;
type Guides = Record<string, XY[]>;
type Draft = { stops: Stop[]; via: Guides; dirty: boolean };
type Handle = { key: string; index: number; offset: number };
type Trace = { points: XY[]; offsets: number[]; handles: Handle[] };
export type Drawing = {
  value: () => {
    stops: number[];
    design?: { via: Guides; added: Stop[] };
  } | null;
};
let roads: Promise<RoadNet> | undefined;
async function loadNetwork() {
  const res = await fetch("/red-sc.bin?v=1");
  if (!res.ok || !res.body) throw Error();
  const raw = await new Response(
    res.body.pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
  return network(new Uint8Array(raw));
}
const dist = (p: XY, q: XY) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const clamp = (n: number, l: number, r: number) => Math.max(l, Math.min(r, n));
const keyOf = (stops: Stop[], i: number) => stops[i].id + ":" + stops[i + 1].id;
function compact(stops: Stop[], via: Guides) {
  const result: Guides = {};
  for (const list of [stops, [...stops].reverse()])
    for (let i = 0; i < list.length - 1; i++) {
      const key = keyOf(list, i);
      if (via[key]?.length) result[key] = via[key];
    }
  return result;
}
function formatLength(pts: XY[]) {
  const n = pts.slice(1).reduce((sum, p, i) => sum + dist(p, pts[i]), 0);
  return n < 1000
    ? Math.round(n) + " m"
    : (n / 1000).toFixed(1).replace(".", ",") + " km";
}
function midpoint(path: XY[], i: number, j: number) {
  let mid = i,
    total = 0;
  for (let k = i; k < j; k++) total += dist(path[k], path[k + 1]);
  for (let k = i; k < j; k++) {
    total -= 2 * dist(path[k], path[k + 1]);
    mid = k;
    if (total <= 0) break;
  }
  return mid;
}
function street(city: MapData, xy: XY) {
  let name = "",
    best = 120;
  for (const [x, y, label] of city.names) {
    const d = Math.hypot(x - xy[0], y - xy[1]);
    if (d < best) {
      best = d;
      name = label;
    }
  }
  return name;
}
type Drag = {
  kind: "map" | "pin" | "bend" | "leg";
  index: number;
  start: XY;
  view: View;
  active: boolean;
  anchor: number;
};
export function RouteEditor({
  line,
  catalog,
  editor,
  children,
  numberField,
}: {
  line?: Line;
  catalog: Stop[];
  editor: Ref<Drawing>;
  children: ReactNode;
  numberField: ReactNode;
}) {
  const [city, setCity] = useState<MapData>(),
    [net, setNet] = useState<RoadNet>();
  const [history, setHistory] = useState<Draft[]>([
    { stops: line?.ida || [], via: line?.shape?.via || {}, dirty: false },
  ]);
  const draft = history[history.length - 1];
  const [back, reverse] = useState(false),
    [problem, report] = useState(""),
    [picked, pick] = useState<number>();
  const [failed, fail] = useState(false),
    [attempt, retry] = useState(0);
  const [{ w, h }, size] = useState({ w: 0, h: 0 }),
    [view, move] = useState<View>({ x: 0, y: 0, scale: 0.09 });
  const [ghost, preview] = useState<XY>();
  const canvas = useRef<HTMLCanvasElement>(null),
    surface = useRef<HTMLDivElement>(null);
  const nextId = useRef(-1),
    drag = useRef<Drag | null>(null),
    fitted = useRef(false);
  const fingers = useRef(new Map<number, XY>());
  const stops = useMemo(
    () => (back ? [...draft.stops].reverse() : draft.stops),
    [draft, back],
  );
  const entries = useMemo(
    () => (city ? stops.map((s) => coordinates(city, s) as XY) : []),
    [stops, city],
  );
  useEffect(() => {
    let active = true;
    Promise.all([
      loadCity(),
      (roads ??= loadNetwork().catch((e) => {
        roads = undefined;
        throw e;
      })),
    ])
      .then(([map, g]) => {
        if (active) {
          setCity(map);
          setNet(g);
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const result = useMemo(() => {
    if (!net || !city) return {};
    try {
      if (!draft.dirty && line && !line.shape && stops.length > 1) {
        const { pins, points } = routeGeometry(
          city,
          stops.map((s) => s.id),
        );
        if (points.length) {
          let last = 0;
          const offsets = pins.map((p, i) => {
            if (!i) return 0;
            if (i === pins.length - 1) return points.length - 1;
            let near = Infinity,
              idx = last;
            for (let j = last; j < points.length; j++) {
              const d = dist(p, points[j]);
              if (d < near) {
                near = d;
                idx = j;
              }
            }
            return (last = idx);
          });
          return { trace: { points, offsets, handles: [] } as Trace };
        }
      }
      const trace = net.trace(city, stops, draft.via) as Trace;
      if (stops.length >= 2) net.trace(city, [...stops].reverse(), draft.via);
      return { trace };
    } catch (e) {
      return {
        error:
          e instanceof Error ? e.message : "No se pudo calcular el recorrido.",
      };
    }
  }, [net, city, stops, draft, !!line]);
  const [movingTrace, setMovingTrace] = useState<Trace>();
  const lastPaint = useRef(0);
  const trace = movingTrace ?? result.trace;
  const pins = trace ? trace.offsets.map((i) => trace.points[i]) : entries;
  function change(list: Stop[], via: Guides = draft.via) {
    if (list.length > 32) {
      report("Se admiten hasta 32 paradas.");
      return;
    }
    const seq = back ? [...list].reverse() : list;
    report("");
    setHistory((prev) => [
      ...prev.slice(-39),
      { stops: seq, via: compact(seq, via), dirty: true },
    ]);
  }
  function undo() {
    report("");
    pick(undefined);
    setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
  }
  useImperativeHandle(editor, () => ({
    value() {
      const empty = draft.stops.find((s) => !s.name.trim());
      if (empty) {
        pick(empty.id);
        report("Escribí un nombre para la parada.");
        surface.current?.scrollIntoView({ block: "center" });
        return null;
      }
      if (!net || !city || result.error || draft.stops.length < 2) {
        report(
          result.error ||
            (!net
              ? "Esperá a que cargue la red vial."
              : "Marcá el inicio y al menos una parada de destino."),
        );
        surface.current?.scrollIntoView({ block: "center" });
        return null;
      }
      return {
        stops: draft.stops.map((s) => s.id),
        design: draft.dirty
          ? { via: draft.via, added: draft.stops.filter((s) => s.id < 0) }
          : undefined,
      };
    },
  }));
  function fit() {
    if (!w || !h) return;
    const pts = trace?.points.length ? trace.points : entries;
    const [x, y, r, b] = pts.length ? bounds(pts) : [-3100, -2250, 3100, 2250];
    const k = clamp(
      Math.min((w - 88) / Math.max(1, r - x), (h - 88) / Math.max(1, b - y)),
      0.006,
      pts.length === 1 ? 0.36 : 1.2,
    );
    move({
      x: w / 2 - ((x + r) * k) / 2,
      y: h / 2 - ((y + b) * k) / 2,
      scale: k,
    });
  }
  useLayoutEffect(() => {
    const el = surface.current!;
    const measure = () => size({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (w && h && city && net && !fitted.current) {
      fitted.current = true;
      fit();
    }
  }, [w, h, city, net, stops]);
  useLayoutEffect(() => {
    if (canvas.current && city && w && h)
      draw(canvas.current, city, view, h, pins);
  }, [view, w, h, city, trace]);
  function zoom(f: number, at: XY = [w / 2, h / 2], dest = at) {
    move((v) => {
      const scale = clamp(v.scale * f, 0.007, 2.6),
        k = scale / v.scale;
      return {
        x: dest[0] - (at[0] - v.x) * k,
        y: dest[1] - (at[1] - v.y) * k,
        scale,
      };
    });
  }
  useEffect(() => {
    const el = surface.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const b = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0016), [
        e.clientX - b.left,
        e.clientY - b.top,
      ]);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function focus(i: number) {
    const p = pins[i];
    if (!p) return;
    pick(stops[i].id);
    const scale = Math.max(view.scale, 0.46);
    move({ scale, x: w / 2 - p[0] * scale, y: h / 2 - p[1] * scale });
  }
  const screen = (p: XY) => pixel(p, view);
  function local(e: React.PointerEvent): XY {
    const b = surface.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  }
  function down(e: React.PointerEvent) {
    if (!city || !net || e.button !== 0) return;
    const p = local(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, p);
    if (fingers.current.size > 1) {
      drag.current = null;
      preview(undefined);
      setMovingTrace(undefined);
      return;
    }
    let kind: Drag["kind"] = "map",
      index = -1,
      anchor = -1;
    const pin = pins.findIndex((q) => dist(screen(q), p) < 16);
    const bend =
      trace?.handles.findIndex(
        (q) => dist(screen(trace.points[q.offset]), p) < 14,
      ) ?? -1;
    if (pin >= 0) {
      index = pin;
      kind = "pin";
    } else if (bend >= 0) {
      index = bend;
      kind = "bend";
    } else if (trace) {
      let best = 12;
      for (let j = 1; j < trace.points.length; j++) {
        const [x, y] = screen(trace.points[j - 1]),
          [u, v] = screen(trace.points[j]),
          dx = u - x,
          dy = v - y;
        const t = clamp(
          ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy || 1),
          0,
          1,
        );
        const d = dist([x + t * dx, y + t * dy], p);
        if (d < best) {
          best = d;
          kind = "leg";
          anchor = j;
          index = trace.offsets.findIndex((n) => n >= j) - 1;
        }
      }
    }
    drag.current = { kind, index, start: p, view, active: false, anchor };
  }
  function motion(e: React.PointerEvent) {
    const map = fingers.current;
    if (!map.has(e.pointerId)) return;
    const old = [...map.values()],
      p = local(e);
    map.set(e.pointerId, p);
    if (map.size === 2) {
      const now = [...map.values()],
        center = (a: XY[]): XY => [
          (a[0][0] + a[1][0]) / 2,
          (a[0][1] + a[1][1]) / 2,
        ];
      zoom(
        dist(now[0], now[1]) / Math.max(1, dist(old[0], old[1])),
        center(old),
        center(now),
      );
      return;
    }
    const g = drag.current;
    if (!g || (!g.active && dist(g.start, p) < 5)) return;
    g.active = true;
    if (g.kind === "map")
      move({
        ...g.view,
        x: g.view.x + p[0] - g.start[0],
        y: g.view.y + p[1] - g.start[1],
      });
    else {
      preview(p);
      if (
        !city ||
        !net ||
        !result.trace ||
        performance.now() - lastPaint.current < 80
      )
        return;
      lastPaint.current = performance.now();
      try {
        if (g.kind === "pin") {
          const [x, y] = locate(p);
          const list = stops.map((s, i) =>
            g.index === i ? { ...s, id: -99999, x, y } : s,
          );
          setMovingTrace(
            net.trace(city, list, remap(stops[g.index].id, -99999)) as Trace,
          );
        } else {
          setMovingTrace(
            net.trace(city, stops, bends(g, p, result.trace)) as Trace,
          );
        }
      } catch {
        setMovingTrace(undefined);
      }
    }
  }
  function bends(g: Drag, p: XY, trace: Trace) {
    const i = g.index;
    const handle = g.kind === "bend" ? trace.handles[i] : undefined;
    const key = handle?.key ?? keyOf(stops, i),
      via = [...(draft.via[key] || [])];
    const idx =
      handle?.index ??
      trace.handles.filter((a) => a.key === key && a.offset < g.anchor).length;
    if (handle && !g.active) via.splice(idx, 1);
    else {
      if (!handle && Object.values(draft.via).flat().length >= 64)
        throw Error("Ya hay 64 puntos de paso.");
      via.splice(idx, handle ? 1 : 0, locate(p));
    }
    return { ...draft.via, [key]: via };
  }
  function remap(old: number, id: number) {
    const via: Guides = {};
    for (const [key, pts] of Object.entries(draft.via))
      via[
        key
          .split(":")
          .map((v) => (+v === old ? id : +v))
          .join(":")
      ] = pts;
    return via;
  }
  function finish(e: React.PointerEvent) {
    fingers.current.delete(e.pointerId);
    const g = drag.current;
    drag.current = null;
    preview(undefined);
    setMovingTrace(undefined);
    if (!g || !city || !net || e.type === "pointercancel") return;
    const p = local(e),
      i = g.index;
    if (g.kind === "map" && g.active) return;
    if (g.kind === "pin" && !g.active) {
      pick(stops[i].id);
      return;
    }
    try {
      if (g.kind === "bend" || (g.kind === "leg" && g.active)) {
        if (!result.trace) return;
        change(stops, bends(g, p, result.trace));
        return;
      }
      const [x, y] = locate(p);
      const replace = g.kind === "pin";
      const before = replace ? stops[i] : undefined;
      const existing = catalog.find(
        (s) =>
          dist(coordinates(city, s) as XY, [x, y]) < 14 && s.id !== before?.id,
      );
      const label = street(city, [x, y]);
      const stop = existing ?? {
        id: before && before.id < 0 ? before.id : nextId.current--,
        name: before?.name || label || "Parada " + (stops.length + 1),
        kind: "Parada",
        place: "Santa Cruz de la Sierra",
        x,
        y,
      };
      if (stops.some((s) => s.id === stop.id && s !== before))
        throw Error("Esta parada ya está en el recorrido.");
      const list = [...stops];
      const at = replace ? i : g.kind === "leg" ? i + 1 : stops.length;
      list.splice(at, replace ? 1 : 0, stop);
      pick(stop.id);
      let guides = before ? remap(before.id, stop.id) : draft.via;
      if (g.kind === "leg" && result.trace) {
        const key = keyOf(stops, i),
          split = result.trace.handles.filter(
            (h) => h.key === key && h.offset < g.anchor,
          ).length;
        const forward = draft.via[key] || [];
        // Un desvío anterior se conserva en el nuevo tramo que lo contiene.
        guides = {
          ...guides,
          [keyOf(list, i)]: forward.slice(0, split),
          [keyOf(list, i + 1)]: forward.slice(split),
        };
        const reverseKey = stops[i + 1].id + ":" + stops[i].id;
        const reverseVia = guides[reverseKey] || [];
        if (reverseVia.length) {
          const rev = net.trace(city, [...stops].reverse(), draft.via) as Trace;
          const k = stops.length - i - 2;
          let pivot = rev.offsets[k];
          for (let j = pivot + 1; j < rev.offsets[k + 1]; j++)
            if (dist(rev.points[j], [x, y]) < dist(rev.points[pivot], [x, y]))
              pivot = j;
          const cut = rev.handles.filter(
            (h) => h.key === reverseKey && h.offset < pivot,
          ).length;
          guides[stops[i + 1].id + ":" + stop.id] = reverseVia.slice(0, cut);
          guides[stop.id + ":" + stops[i].id] = reverseVia.slice(cut);
        }
      }
      change(list, guides);
    } catch (err) {
      report(err instanceof Error ? err.message : "Revisá la ubicación.");
    }
  }
  function locate([x, y]: XY): XY {
    return net!.xy(
      net!.snap([(x - view.x) / view.scale, (y - view.y) / view.scale]),
    ) as XY;
  }
  function reorder(i: number, d: number) {
    const list = [...stops];
    list.splice(i + d, 0, ...list.splice(i, 1));
    change(list);
  }
  const selected = stops.find((s) => s.id === picked);
  const path = trace?.points.map(screen);
  const arrows =
    trace?.offsets
      .slice(1)
      .map((end, i) => midpoint(trace.points, trace.offsets[i], end)) ?? [];
  const lineColor = back ? "#116f75" : "#8c163f";
  return (
    <div className="routeStudio">
      <div className="routeWorkspace">
        <div className="routeBar">
          <div>
            {["Ida", "Vuelta"].map((title, i) => (
              <button
                type="button"
                key={title}
                aria-pressed={back === !!i}
                onClick={() => {
                  reverse(!!i);
                  report("");
                }}
              >
                {title}
              </button>
            ))}
          </div>
          <span>
            {stops.length} {stops.length === 1 ? "parada" : "paradas"} ·{" "}
            {formatLength(trace?.points ?? [])}
          </span>
          <button
            type="button"
            title="Deshacer"
            aria-label="Deshacer"
            disabled={history.length === 1}
            onClick={undo}
          >
            <Undo2 size={18} />
          </button>
        </div>
        <div className="routeFrame">
          <div
            ref={surface}
            className="routeSurface"
            role="application"
            aria-label="Editor de paradas de Santa Cruz"
            onPointerDown={down}
            onPointerMove={motion}
            onPointerUp={finish}
            onPointerCancel={finish}
          >
            <canvas ref={canvas} />
            <svg width={w} height={h} aria-hidden="true">
              {path && path.length > 1 && (
                <>
                  <polyline
                    points={path.join(" ")}
                    stroke="white"
                    strokeWidth="10"
                    fill="none"
                    strokeLinejoin="round"
                  />
                  <polyline
                    points={path.join(" ")}
                    stroke={lineColor}
                    strokeWidth="6"
                    fill="none"
                    strokeLinejoin="round"
                  />
                  {arrows.map((k) => {
                    const [x, y] = path[k],
                      b = path[k + 1];
                    if (!b) return null;
                    return (
                      <path
                        key={k}
                        d="M-5 -4L1 0L-5 4"
                        fill="none"
                        stroke="white"
                        strokeWidth="2.5"
                        transform={`translate(${x} ${y}) rotate(${(Math.atan2(b[1] - y, b[0] - x) * 180) / Math.PI})`}
                      />
                    );
                  })}
                  {trace?.handles.map((a) => {
                    const [x, y] = path[a.offset];
                    return (
                      <circle
                        key={a.offset}
                        cx={x}
                        cy={y}
                        r={7}
                        fill="white"
                        stroke={lineColor}
                        strokeWidth="3"
                      />
                    );
                  })}
                </>
              )}
              {pins.map((p, i) => {
                const [x, y] = screen(p);
                return (
                  <g key={stops[i].id} transform={`translate(${x} ${y})`}>
                    {picked === stops[i].id && (
                      <circle r={20} fill={lineColor} opacity=".22" />
                    )}
                    <circle
                      r={13}
                      fill={
                        i === 0
                          ? "#17724e"
                          : i === pins.length - 1
                            ? lineColor
                            : "#fff"
                      }
                      stroke={
                        i === 0 || i === pins.length - 1 ? "white" : lineColor
                      }
                      strokeWidth={2.5}
                    />
                    <text
                      textAnchor="middle"
                      y="4"
                      fontSize="12"
                      fontWeight="800"
                      fill={
                        i === 0 || i === pins.length - 1 ? "white" : lineColor
                      }
                    >
                      {i + 1}
                    </text>
                  </g>
                );
              })}
              {ghost && drag.current && (
                <>
                  <line
                    x1={drag.current.start[0]}
                    y1={drag.current.start[1]}
                    x2={ghost[0]}
                    y2={ghost[1]}
                    stroke={lineColor}
                    strokeDasharray="5 3"
                    strokeWidth="3"
                  />
                  <circle
                    cx={ghost[0]}
                    cy={ghost[1]}
                    r="9"
                    fill={lineColor}
                    stroke="white"
                    strokeWidth="3"
                  />
                </>
              )}
            </svg>
          </div>
          <div className="routeTools">
            {(
              [
                ["Acercar", Plus, () => zoom(1.6)],
                ["Alejar", Minus, () => zoom(1 / 1.6)],
                ["Ver toda la ruta", LocateFixed, fit],
              ] as const
            ).map(([title, Icon, act]) => (
              <button
                type="button"
                key={title}
                aria-label={title}
                title={title}
                onClick={act}
              >
                <Icon size={18} />
              </button>
            ))}
          </div>
          <a
            className="routeCredit"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap
          </a>
          {!net && (
            <div className="routeWait">
              {failed ? (
                <button
                  type="button"
                  onClick={() => {
                    fail(false);
                    retry(attempt + 1);
                  }}
                >
                  Reintentar carga del mapa
                </button>
              ) : (
                "Cargando calles de Santa Cruz…"
              )}
            </div>
          )}
        </div>
        {problem || result.error ? (
          <div className="warning" role="alert">
            {problem || result.error}
          </div>
        ) : (
          <div className="routeHelp">
            <Route size={20} />
            <span>
              {!stops.length
                ? "Tocá el mapa para marcar el inicio."
                : stops.length === 1
                  ? "Tocá otra calle para marcar el destino."
                  : "Tocá el mapa para continuar o la línea para insertar una parada. Arrastrá el trazo para cambiar de calle."}{" "}
              {trace?.handles.length
                ? "Tocá un punto blanco para quitar el desvío."
                : ""}
            </span>
          </div>
        )}
        {selected && (
          <div className="routeSelected">
            <MapPin size={18} />
            {selected.id < 0 ? (
              <input
                aria-label="Nombre de la parada"
                value={selected.name}
                maxLength={70}
                placeholder="Nombre de la parada"
                required
                onChange={(e) => {
                  const name = e.target.value;
                  setHistory((prev) => [
                    ...prev.slice(0, -1),
                    {
                      ...draft,
                      stops: draft.stops.map((s) =>
                        s.id === selected.id ? { ...s, name } : s,
                      ),
                    },
                  ]);
                }}
              />
            ) : (
              <span>{selected.name}</span>
            )}
            <button
              type="button"
              aria-label="Cerrar selección"
              onClick={() => pick(undefined)}
            >
              <Check size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="routeDetails stack">
        {numberField}
        <section className="routeList">
          <h3>Paradas de {back ? "vuelta" : "ida"}</h3>
          <small>
            Arrastrá los números en el mapa para mover paradas. La vuelta
            invierte el orden y calcula sus propias calles.
          </small>
          {stops.map((s, i) => (
            <div className="routeRow" key={s.id}>
              <span>{i + 1}</span>
              <button
                type="button"
                className="routeName"
                onClick={() => focus(i)}
              >
                {s.name || "Sin nombre"}
                <small>
                  {i === 0
                    ? "Inicio"
                    : i === stops.length - 1
                      ? "Destino"
                      : "Intermedia"}
                </small>
              </button>
              <button
                type="button"
                disabled={!i}
                aria-label={"Subir parada " + (i + 1)}
                onClick={() => reorder(i, -1)}
              >
                <ChevronUp size={16} />
              </button>
              <button
                type="button"
                disabled={i === stops.length - 1}
                aria-label={"Bajar parada " + (i + 1)}
                onClick={() => reorder(i, 1)}
              >
                <ChevronDown size={16} />
              </button>
              <button
                type="button"
                aria-label={"Quitar parada " + (i + 1)}
                onClick={() => change(stops.filter((t) => t.id !== s.id))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {stops.length < 32 && (
            <Select
              value=""
              aria-label="Agregar parada"
              onChange={(e) => {
                const s = catalog.find((s) => s.id === +e.target.value);
                if (s) {
                  change([...stops, s]);
                  pick(s.id);
                  fitted.current = false;
                }
              }}
            >
              <option value="">Agregar parada existente…</option>
              {catalog
                .filter((s) => !stops.some((t) => s.id === t.id))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </Select>
          )}
        </section>
        {children}
      </div>
    </div>
  );
}
