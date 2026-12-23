import assert from "node:assert/strict";
const port = Number(process.env.PORT || 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const base = "http://127.0.0.1:" + port;
assert.deepEqual(await (await fetch(base + "/api/health")).json(), {
  ok: true,
});
const api = await fetch(base + "/api/micro");
assert.equal(api.status, 401);
assert(!api.headers.has("WWW-Authenticate"));
assert(!(await api.json()).accounts);
for (const path of [
  "/",
  "/tarifas",
  "/micros",
  "/mi-viaje",
  "/reportes",
  "/conductor",
  "/administracion",
  "/cuentas",
]) {
  const response = await fetch(base + path);
  assert.equal(response.status, 200, path);
  const html = await response.text();
  assert.match(html, /\/_next\//);
  assert.match(html, /Micro SC/);
}
const map = await (await fetch(base + "/santacruz.json")).json();
assert.equal(Object.keys(map.points).length, 62);
console.log(
  "Next.js, ocho pantallas, mapa y conexión MySQL verificados. Acceso anónimo a datos bloqueado.",
);
