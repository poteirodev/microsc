import { publish } from "../../../server/events";
import { database } from "../../../server/connection";
import { serve } from "../../../server/http.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function api(request: Request) {
  const response = await serve(database, request);
  if (request.method === "POST" && response.ok) publish();
  return response;
}
export { api as GET, api as POST };
