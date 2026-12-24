import { routeGeometry } from "./Cartography.ts";
export const dwell = 12,
  leg = 60;
export function along(at, time) {
  const i = Math.min(at.length - 1, Math.floor(time / leg));
  const progress = Math.max(0, ((time % leg) - dwell) / (leg - dwell));
  return at[i] + progress * ((at[i + 1] ?? at[i]) - at[i]);
}
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function track(city, line, dir) {
  const stops = line[dir],
    { points, pins } = routeGeometry(
      city,
      stops.map((s) => s.id),
      line.shape?.[dir],
    );
  if (!points.length) return null;
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
  function nearest(pos) {
    let best = Infinity,
      d = 0;
    for (let j = 1; j < points.length; j++) {
      const [x, y] = points[j - 1],
        dx = points[j][0] - x,
        dy = points[j][1] - y;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((pos[0] - x) * dx + (pos[1] - y) * dy) / (dx * dx + dy * dy || 1),
        ),
      );
      const gap = distance(pos, [x + t * dx, y + t * dy]);
      if (gap < best) {
        best = gap;
        d = lengths[j - 1] + t * (lengths[j] - lengths[j - 1]);
      }
    }
    return { d, best };
  }
  const at =
    line.shape?.[dir]?.offsets.map((i) => lengths[i]) ??
    pins.map((p) => nearest(p).d);
  const posAt = (n) => {
    const j = lengths.findIndex((l) => l >= n);
    if (j < 1) return j === 0 ? points[0] : points.at(-1);
    const t = (n - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    return points[j].map((x, k) => x * t + points[j - 1][k] * (1 - t));
  };
  return { at, nearest, posAt, pins, stops };
}
export function circuit(city, line) {
  const outbound = track(city, line, "ida"),
    back = track(city, line, "vuelta");
  const half = (line.ida.length - 1) * leg + dwell;
  return (phase) => {
    const time = phase % (2 * half),
      path = time < half ? outbound : back;
    if (!path) return null;
    const at = time % half;
    return {
      pos: path.posAt(along(path.at, at)),
      here: at % leg < dwell,
      reverse: time >= half,
    };
  };
}
