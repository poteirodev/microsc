import { database } from "../../../server/connection";
import { identity } from "../../../server/accounts.mjs";
import { listeners } from "../../../server/events";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await identity((await database()).query, req, false);
  } catch {
    return new Response(null, { status: 401 });
  }
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const enc = new TextEncoder();
      let closed = false;
      function send(text: string) {
        if (!closed)
          try {
            ctrl.enqueue(enc.encode(text + "\n\n"));
          } catch {
            cleanup();
          }
      }
      const signal = () => send("data: changed");
      const beat = setInterval(() => send(": ping"), 15000);
      const expiry = setTimeout(() => {
        cleanup();
        try {
          ctrl.close();
        } catch {}
      }, 300000);
      cleanup = () => {
        closed = true;
        clearInterval(beat);
        clearTimeout(expiry);
        listeners.delete(signal);
        req.signal.removeEventListener("abort", cleanup);
      };
      listeners.add(signal);
      req.signal.addEventListener("abort", cleanup);
      if (req.signal.aborted) cleanup();
      else send("retry: 2000\nevent: ready\ndata: ok");
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
