import { database } from "../../../server/connection";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const { query } = await database();
    const [lines] = await query([["SELECT id_linea FROM LINEA LIMIT 1"]]);
    if (lines.length) return Response.json({ ok: true }, { headers });
  } catch {
    // El diagnóstico público no devuelve errores del servidor ni credenciales.
  }
  return Response.json({ ok: false }, { status: 503, headers });
}
