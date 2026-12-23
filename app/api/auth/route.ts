import { publish } from "../../../server/events";
import { database } from "../../../server/connection";
import { serve } from "../../../server/http.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const response = await serve(database, request, true);
  if (request.method === "POST" && response.ok) publish();
  return response;
}
