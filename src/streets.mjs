// El mismo grafo dirigido y los mismos costos se usan en la vista previa y al guardar.
export const coordinates = (city, s) => {
  const ll = city.points[s.id];
  return ll
    ? [
        Math.round((ll[1] + 63.18) * 106000),
        Math.round((-17.78 - ll[0]) * 111320),
      ]
    : [s.x, s.y];
};
export function network(bytes) {
  const raw = new Int32Array(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength / 4,
  );
  const n = raw[0],
    edgeCount = raw[1],
    xs = raw.subarray(2, 2 + n),
    ys = raw.subarray(2 + n, 2 + 2 * n);
  const offsets = raw.subarray(2 + 2 * n, 3 + 3 * n),
    arcs = raw.subarray(3 + 3 * n, 3 + 3 * n + edgeCount);
  const forbidden = new Map(),
    grid = new Map(),
    link = new Int32Array(n),
    cache = new Map();
  for (let k = 3 + 3 * n + edgeCount; k < raw.length; k += 3) {
    const a = raw[k],
      b = raw[k + 1],
      c = raw[k + 2];
    if (!forbidden.has(b)) forbidden.set(b, new Set());
    forbidden.get(b).add(a * n + c);
  }
  const cell = (x, y) => x * 10000 + y;
  for (let i = 0; i < n; i++) {
    const k = cell(Math.floor(xs[i] / 100), Math.floor(ys[i] / 100));
    link[i] = grid.get(k) ?? -1;
    grid.set(k, i);
  }
  const distance = (a, b) => Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
  function snap(p, radius = 85) {
    let best = radius,
      id = -1;
    const [x, y] = p.map((n) => Math.floor(n / 100));
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (
          let index = grid.get(cell(i, j)) ?? -1;
          index >= 0;
          index = link[index]
        ) {
          const d = Math.hypot(xs[index] - p[0], ys[index] - p[1]);
          if (d < best) {
            best = d;
            id = index;
          }
        }
    if (id < 0)
      throw Error(
        "No hay una calle habilitada cerca. Acercá el mapa y elegí otra ubicación.",
      );
    return id;
  }
  const xy = (i) => [xs[i], ys[i]];
  // A* con cola de prioridad. En intersecciones restringidas se distingue el acceso.
  function path(from, to, previous = -1) {
    const key = previous + ":" + from + ":" + to;
    if (cache.has(key)) return cache.get(key);
    const queue = [],
      scores = new Map();
    function push(q) {
      let i = queue.length;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (queue[parent].f <= q.f) break;
        queue[i] = queue[parent];
        i = parent;
      }
      queue[i] = q;
    }
    function pop() {
      const first = queue[0],
        last = queue.pop();
      if (queue.length) {
        let i = 0;
        while (i * 2 + 1 < queue.length) {
          let child = i * 2 + 1;
          if (child + 1 < queue.length && queue[child + 1].f < queue[child].f)
            child++;
          if (queue[child].f >= last.f) break;
          queue[i] = queue[child];
          i = child;
        }
        queue[i] = last;
      }
      return first;
    }
    function visit(n, prev, g, parent) {
      const state = forbidden.has(n) ? n + (prev + 1) * xs.length : n;
      if ((scores.get(state) ?? Infinity) <= g) return;
      scores.set(state, g);
      push({ n, prev, g, parent, state, f: g + distance(n, to) });
    }
    visit(from, previous, 0, null);
    while (queue.length) {
      const q = pop();
      if (q.g !== scores.get(q.state)) continue;
      if (q.n === to) {
        const route = [];
        for (let step = q; step; step = step.parent) route.push(step.n);
        if (cache.size >= 160) cache.delete(cache.keys().next().value);
        cache.set(key, route.reverse());
        return route;
      }
      const ban = forbidden.get(q.n);
      for (let i = offsets[q.n]; i < offsets[q.n + 1]; i++) {
        const v = arcs[i] >>> 8;
        if (ban?.has(q.prev * xs.length + v)) continue;
        const cost =
          (distance(q.n, v) * (arcs[i] & 255)) / 100 + (v === q.prev ? 450 : 0);
        visit(v, q.n, q.g + cost, q);
      }
    }
    throw Error(
      "No se encontró un recorrido válido. Cambiá la parada o el desvío.",
    );
  }
  function trace(city, stops, via = {}) {
    const pins = stops.map((s) => snap(coordinates(city, s)));
    const points = [],
      offsets = [],
      handles = [];
    let previous = -1;
    if (pins.length) {
      points.push(xy(pins[0]));
      offsets.push(0);
    }
    for (let i = 1; i < pins.length; i++) {
      const key = stops[i - 1].id + ":" + stops[i].id;
      const targets = [...(via[key] || []).map((p) => snap(p)), pins[i]];
      let from = pins[i - 1];
      for (let j = 0; j < targets.length; j++) {
        const target = targets[j];
        if (from === target)
          throw Error(
            "Dos puntos coinciden en el tramo " + i + ". Separalos un poco.",
          );
        const ids = path(from, target, previous);
        previous = ids.at(-2);
        for (let k = 1; k < ids.length; k++) points.push(xy(ids[k]));
        from = target;
        if (j < targets.length - 1)
          handles.push({ key, index: j, offset: points.length - 1 });
        if (points.length > 18000)
          throw Error("El recorrido es demasiado largo. Revisá los desvíos.");
      }
      offsets.push(points.length - 1);
    }
    return { points, offsets, handles };
  }
  return { snap, xy, trace };
}
