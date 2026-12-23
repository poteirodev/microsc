// Adaptador exclusivo para la suite del piloto anterior con datos ficticios.
import { read, prepare } from "../server/read.mjs";
import { changes } from "../server/service.mjs";
import {
  actions,
  travelChanges,
  travelState,
  InputError,
} from "../server/transfers.mjs";
function check(ok, message) {
  if (!ok) throw new InputError(message);
}
export async function handle(db, request) {
  try {
    if (!["GET", "POST"].includes(request.method))
      return Response.json({ error: "Método no permitido." }, { status: 405 });
    await prepare(db);
    const key = request.headers.get("x-viaje") || "";
    const device = /^[a-f0-9]{32}$/.test(key) ? key : "";
    const current = async () => ({
      ...(await read(db)),
      trips: await travelState(db, device),
      clock: Date.now(),
    });
    let data = await current();
    if (request.method === "POST") {
      check(
        request.headers.get("content-type")?.split(";")[0] ===
          "application/json" &&
          request.headers.get("sec-fetch-site") !== "cross-site",
        "Solicitud no válida.",
      );
      const raw = await request.text();
      check(raw.length <= 8192, "El envío es demasiado largo.");
      const payload = JSON.parse(raw);
      await db(
        actions.has(payload?.action)
          ? await travelChanges(db, data, payload, device, 1)
          : changes(data, payload, payload.action === "review" ? 2 : 1),
      );
      data = await current();
    }
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (
      /VIAJE\.(version|sesion_activa|micro_inicial)|TRANSBORDO\.viaje_pendiente/i.test(
        e.message,
      )
    )
      return Response.json(
        {
          error:
            "El viaje o el micro cambió. Actualizá los datos y revisá el estado del pase.",
        },
        { status: 409 },
      );
    const conflict =
      e.code === "ER_DUP_ENTRY" || /unique constraint/i.test(e.message);
    const bad = e instanceof InputError || e instanceof SyntaxError;
    if (!bad && !conflict)
      console.error("Error de persistencia", e.code || e.message);
    return Response.json(
      {
        error: conflict
          ? "Ya existe un registro con ese número, placa, correo o licencia."
          : bad
            ? e instanceof InputError
              ? e.message
              : "Datos inválidos."
            : "No se pudo consultar la base de datos. Volvé a intentar.",
      },
      { status: conflict ? 409 : bad ? 400 : 500 },
    );
  }
}
