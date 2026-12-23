// Genera el gráfico cartográfico del acceso a partir de la misma red de la línea 8.
// Solo se ejecuta al actualizar la cartografía.
import fs from "node:fs";
const geo = JSON.parse(fs.readFileSync("public/santacruz.json", "utf8"));
const point = (x, y) => [
  Math.round((x + 3900) / 5),
  Math.round((y + 1750) / 5),
];
const path = (values) => {
  let out = "";
  for (let i = 0; i < values.length; i += 2)
    out += (i ? " " : "M") + point(values[i], values[i + 1]).join(" ");
  return out;
};
const layers = [];
for (const [level, width, opacity] of [
  [1, 1, 0.13],
  [2, 2, 0.2],
  [3, 3, 0.2],
  [4, 4, 0.25],
]) {
  const roads = geo.roads[level].filter((road) =>
    road.some(
      (x, i) =>
        !(i % 2) &&
        x > -4000 &&
        x < 1050 &&
        road[i + 1] > -1900 &&
        road[i + 1] < 4400,
    ),
  );
  layers.push(
    '<path opacity="' +
      opacity +
      '" stroke-width="' +
      width +
      '" d="' +
      roads.map(path).join("") +
      '"/>',
  );
}
const first = geo.paths["101:102"],
  last = geo.paths["102:103"];
const pins = [
  first.slice(0, 2),
  ...geo.sections.find((s) => s.ids[0] === 101 && s.ids.at(-1) === 102).pins,
  last.slice(0, 2),
  ...geo.sections.find((s) => s.ids[0] === 102 && s.ids.at(-1) === 103).pins,
  last.slice(-2),
];
const circles = pins.map(([x, y], i) => {
  const [a, b] = point(x, y);
  const edge = i === 0 || i === pins.length - 1;
  return (
    '<circle cx="' +
    a +
    '" cy="' +
    b +
    '" r="' +
    (edge ? 19 : 10) +
    '" stroke-width="' +
    (edge ? 8 : 5) +
    '" fill="#791939" stroke="#ffe1dc"/>' +
    (edge
      ? '<circle cx="' +
        a +
        '" cy="' +
        b +
        '" r="6" fill="white" stroke="none"/>'
      : "")
  );
});
fs.writeFileSync(
  "public/acceso.svg",
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 1200" fill="none" stroke="#ffb1bf" stroke-linejoin="round" stroke-linecap="round"><title>Línea 8 · Santa Cruz de la Sierra · © OpenStreetMap</title>' +
    layers.join("") +
    '<path d="' +
    path([...first, ...last]) +
    '" stroke="#ffd1c9" stroke-width="9"/>' +
    circles.join("") +
    "</svg>",
);
