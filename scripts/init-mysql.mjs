import { initSchema, openMySQL } from "../server/mysql.mjs";
import { prepare, read } from "../server/read.mjs";
const db = await openMySQL();
try {
  await initSchema(db);
  await prepare(db.query);
  const { lines, stops, buses } = await read(db.query);
  console.log(
    "MySQL listo · " +
      lines.length +
      " líneas · " +
      stops.length +
      " paradas · " +
      buses.length +
      " micros",
  );
} catch (e) {
  console.error(
    "No se pudo preparar MySQL. Revisá el servidor, la base creada y los permisos de .env.",
    e.code || e.message,
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
