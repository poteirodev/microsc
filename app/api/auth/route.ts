import { database } from "../../../server/connection";
import { serve } from "../../../server/http.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function POST(request: Request) {
  return serve(database, request, true);
}
