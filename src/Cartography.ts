// Plano de Santa Cruz. Coordenadas locales en metros (este, sur) desde 63,18 O y 17,78 S.
// Todos los elementos de la base proceden del mismo recorte de OpenStreetMap.
export type XY = [number, number];
type Bounds = [number, number, number, number];
type Street = [number, number, string, number, number, number];
type Place = [number, number, string, number];
type Data = {
  sections: { ids: number[]; pins: XY[] }[];
  points: Record<number, XY>;
  paths: Record<string, number[]>;
  roads: Record<string, number[][]>;
  areas: Record<string, number[][]>;
  poi: Place[];
  names: Street[];
};
type Feature = { bounds: Bounds; coords: number[] };
type Group = Record<number, Feature[]>;
export type MapData = {
  sections: Data["sections"];
  points: Data["points"];
  paths: Data["paths"];
  areas: Group;
  roads: Group;
  poi: Place[];
  names: Street[];
};
export type View = { x: number; y: number; scale: number };
export const point = ([lat, lon]: XY): XY => [
  Math.round((lon + 63.18) * 106000),
  Math.round((-17.78 - lat) * 111320),
];
// En vías divididas, cada sentido usa sus propios puntos sobre la calle.
// Si el administrador cambia la secuencia, encadenamos los tramos por pares.
export function routeGeometry(
  city: Pick<MapData, "points" | "paths" | "sections">,
  ids: number[],
  shape?: { points: XY[]; offsets: number[] },
) {
  if (shape)
    return {
      points: shape.points,
      pins: shape.offsets.map((i) => shape.points[i]),
    };
  const pins = ids.map((id) =>
    city.points[id] ? point(city.points[id]) : ([0, 0] as XY),
  );
  const points: XY[] = [];
  for (let i = 0; i < ids.length - 1;) {
    const section = city.sections.find((s) =>
      s.ids.every((id, j) => ids[i + j] === id),
    );
    const end = i + (section ? section.ids.length - 1 : 1);
    section?.pins.forEach((p, k) => {
      pins[i + 1 + k] = p;
    });
    const link = city.paths[ids[i] + ":" + ids[end]];
    if (!link) return { pins, points: [] };
    for (let p = i === 0 ? 0 : 2; p < link.length; p += 2)
      points.push([link[p], link[p + 1]]);
    i = end;
  }
  return { pins, points };
}
export const pixel = ([x, y]: XY, v: View): XY => [
  x * v.scale + v.x,
  y * v.scale + v.y,
];
export function bounds(points: XY[]): Bounds {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [x, y] of points) {
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return [left, top, right, bottom];
}
function spatial(data: Data["roads"]) {
  const result: Group = {};
  for (const [key, lines] of Object.entries(data)) {
    result[+key] = lines.map((coords) => {
      let l = Infinity,
        t = Infinity,
        r = -Infinity,
        b = -Infinity;
      for (let i = 0; i < coords.length; i += 2) {
        const x = coords[i],
          y = coords[i + 1];
        l = Math.min(x, l);
        t = Math.min(y, t);
        r = Math.max(x, r);
        b = Math.max(y, b);
      }
      return { coords, bounds: [l, t, r, b] };
    });
  }
  return result;
}
let city: Promise<MapData> | undefined;
export function loadCity() {
  return (city ??= fetch("/santacruz.json?v=paradas1")
    .then(async (res) => {
      if (!res.ok) throw Error("Mapa no disponible");
      const source = (await res.json()) as Data;
      return {
        sections: source.sections ?? [],
        points: source.points,
        paths: source.paths,
        roads: spatial(source.roads),
        areas: spatial(source.areas),
        poi: source.poi,
        names: source.names,
      };
    })
    .catch((e) => {
      city = undefined;
      throw e;
    }));
}
const inside = (a: Bounds, b: Bounds) =>
  a[0] < b[2] && a[1] < b[3] && a[2] > b[0] && a[3] > b[1];
export function draw(
  el: HTMLCanvasElement,
  city: MapData,
  v: View,
  room: number,
  stops: XY[],
) {
  const ctx = el.getContext("2d", { alpha: false });
  if (!ctx) return;
  const w = el.clientWidth,
    h = el.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (el.width !== Math.round(w * ratio)) el.width = Math.round(w * ratio);
  if (el.height !== Math.round(h * ratio)) el.height = Math.round(h * ratio);
  const { x, y, scale: k } = v;
  const visible: Bounds = [
    (-20 - x) / k,
    (-20 - y) / k,
    (w + 20 - x) / k,
    (h + 20 - y) / k,
  ];
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = "#eeedeb";
  ctx.fillRect(0, 0, w, h);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  function trace(layer: Feature[]) {
    ctx!.beginPath();
    for (const f of layer || []) {
      if (!inside(f.bounds, visible)) continue;
      const c = f.coords;
      ctx!.moveTo(x + c[0] * k, y + c[1] * k);
      for (let i = 2; i < c.length; i += 2)
        ctx!.lineTo(x + c[i] * k, y + c[i + 1] * k);
    }
  }
  function stroke(width: number, color: string) {
    ctx!.strokeStyle = color;
    ctx!.lineWidth = width;
    ctx!.stroke();
  }
  for (const [i, fill] of [
    [3, "#e3e5e8"],
    [4, "#e4e3ed"],
    [1, "#bde3be"],
    [2, "#9bd6ec"],
  ] as const) {
    trace(city.areas[i]);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(layer: number, width: number, ink: string) {
    trace(city.roads[layer]);
    stroke(width, ink);
  }
  line(-3, Math.max(3, k * 19), "#9bd6ec");
  line(-4, Math.max(1, Math.min(3, k * 2)), "#a7d8eb");
  line(-2, Math.max(4, k * 28), "#c5cdd4");
  if (k >= 0.26) line(0, Math.min(4, k * 4), "#fafcfb");
  if (k > 0.033) line(1, Math.max(0.64, Math.min(8, k * 9)), "#fff");
  ctx.setLineDash([4, 4]);
  line(-1, 1.2, "#c5beb8");
  ctx.setLineDash([]);
  const wide = Math.max(1.3, Math.min(16, k * 17 + 1.1));
  for (const i of [2, 3, 4]) line(i, (wide * (i - 0.15)) / 3 + 0.95, "#d6d2d2");
  for (const i of [2, 3, 4])
    line(
      i,
      (wide * (i - 0.15)) / 3,
      i === 4 ? "#fff7dd" : i === 3 ? "#fffdf3" : "#fff",
    );
  if (k > 0.14) line(4, 0.9, "#ebd6a1");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const used: Bounds[] = stops.map((p) => {
    const [a, b] = pixel(p, v);
    return [a - 67, b - 60, a + 67, b + 60];
  });
  const displayed = new Set<string>();
  function label(
    a: number,
    b: number,
    name: string,
    angle: number,
    size: number,
    weight: number,
    ink: string,
    pad = 10,
  ) {
    if (displayed.has(name) || a < 0 || b < 14 || a > w || b > room - 15)
      return;
    const rad = (angle * Math.PI) / 180;
    ctx!.font = weight + " " + size + "px Inter, sans-serif";
    const width = ctx!.measureText(name).width / 2;
    const rx =
      width * Math.abs(Math.cos(rad)) + size * Math.abs(Math.sin(rad)) * 0.55;
    const ry =
      width * Math.abs(Math.sin(rad)) + size * Math.abs(Math.cos(rad)) * 0.55;
    const box: Bounds = [
      a - rx - pad,
      b - ry - pad,
      a + rx + pad,
      b + ry + pad,
    ];
    if (box[0] < -3 || box[2] > w + 3 || used.some((rect) => inside(rect, box)))
      return;
    used.push(box);
    displayed.add(name);
    ctx!.save();
    ctx!.translate(a, b);
    ctx!.rotate(rad);
    ctx!.strokeStyle = "rgba(255,255,255,.94)";
    ctx!.lineWidth = 3;
    ctx!.strokeText(name, 0, 0);
    ctx!.fillStyle = ink;
    ctx!.fillText(name, 0, 0);
    ctx!.restore();
  }
  function places(types: number[]) {
    for (const [a, b, name, type] of city.poi) {
      if (!types.includes(type) || k < [0, 0.018, 0.12, 0.13, 0.1, 0.48][type])
        continue;
      if (type === 0 && k > 0.23) continue;
      label(
        x + a * k,
        y + b * k,
        type === 1 || type === 2 ? name.toUpperCase() : name,
        0,
        [17, 13, 11, 12, 12, 11][type],
        type === 0 ? 725 : 620,
        ["#574a50", "#70676b", "#8c8589", "#656d84", "#398053", "#717683"][
          type
        ],
        type === 2 ? 18 : 10,
      );
    }
  }
  places([0, 1]);
  function roads(lo: number, hi: number) {
    for (const [a, b, name, rank, angle, length] of city.names) {
      if (
        rank < lo ||
        rank > hi ||
        k < (rank <= 1 ? 0.37 : rank === 2 ? 0.14 : 0.048) ||
        length * k < Math.min(96, name.length * 4)
      )
        continue;
      label(
        x + a * k,
        y + b * k,
        name,
        angle,
        rank > 2 ? 12 : 11,
        rank > 2 ? 590 : 500,
        rank > 2 ? "#706b6b" : "#7d777a",
        rank > 2 ? 10 : 8,
      );
    }
  }
  roads(3, 4);
  places([4, 3, 2]);
  roads(1, 2);
  places([5]);
}
