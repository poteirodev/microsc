import assert from "node:assert/strict";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const port = Number(process.env.PORT || 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const base = "http://127.0.0.1:" + port;
const key = process.env.MICROSC_DEMO_PASSWORD;
const headers = key
  ? { authorization: "Basic " + Buffer.from("grupo:" + key).toString("base64") }
  : {};
async function get(path, auth = true) {
  const r = await fetch(base + path, {
    headers: auth ? headers : {},
    redirect: "manual",
  });
  assert.equal(r.status, 200, path + " devolvió " + r.status);
  return r;
}
assert.deepEqual(await (await get("/api/health", false)).json(), { ok: true });
if (key) {
  for (const path of ["/", "/administracion", "/api/micro"]) {
    const denial = await fetch(base + path, { redirect: "manual" });
    assert.equal(denial.status, 401, path);
  }
}
for (const path of [
  "/",
  "/tarifas",
  "/micros",
  "/mi-viaje",
  "/reportes",
  "/conductor",
  "/administracion",
]) {
  const html = await (await get(path)).text();
  assert.match(html, /\/_next\//, path);
  assert.match(html, /Micro SC/, path);
  if (key) assert(!html.includes(key));
}
const data = await (await get("/api/micro")).json();
assert(data.lines.length && data.stops.length && data.buses.length);
const map = await (await get("/santacruz.json")).json();
for (const stop of data.stops) assert(map.points[stop.id]);
console.log("Next.js y MySQL disponibles en el puerto", port);
console.log(
  "7 páginas, mapa y API verificados.",
  data.lines.length,
  "líneas,",
  data.stops.length,
  "paradas y",
  data.buses.length,
  "micros.",
);
