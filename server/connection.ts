import { openMySQL } from "./mysql.mjs";

// Una sola reserva de conexiones por proceso, incluso durante la recarga en desarrollo.
type Database = Awaited<ReturnType<typeof openMySQL>>;
const runtime = globalThis as typeof globalThis & {
  microSC?: Promise<Database>;
};
export function database() {
  return (runtime.microSC ??= openMySQL().catch((error) => {
    delete runtime.microSC;
    throw error;
  }));
}
