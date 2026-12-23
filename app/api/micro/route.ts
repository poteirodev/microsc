import { database } from "../../../server/connection";
import { handle } from "../../../server/service.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function api(request: Request) {
  if (
    request.method === "POST" &&
    Number(request.headers.get("content-length")) > 8192
  ) {
    return Response.json(
      { error: "El envío es demasiado largo." },
      { status: 413 },
    );
  }
  try {
    const { query } = await database();
    return await handle(query, request);
  } catch {
    return Response.json(
      {
        error: "No se pudo abrir MySQL. Revisá la configuración del servidor.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export { api as GET, api as POST };
