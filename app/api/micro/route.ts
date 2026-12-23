import { database } from "../../../server/connection";
import { serve } from "../../../server/http.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function api(request: Request) {
  return serve(database, request);
}
export { api as GET, api as POST };
