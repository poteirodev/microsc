import { bootstrap } from "../server/accounts.mjs";
import { initSchema, openMySQL } from "../server/mysql.mjs";
import { prepare, read } from "../server/read.mjs";
const db = await openMySQL();
try {
  await initSchema(db);
  await prepare(db.query);
  const [access] = await db.query([["SELECT 1 FROM CUENTA LIMIT 1"]]);
  if (
    !access.length &&
    (!process.env.MICROSC_ADMIN_EMAIL || !process.env.MICROSC_ADMIN_PASSWORD)
  )
    throw new Error(
      "Primer inicio. Configurá MICROSC_ADMIN_EMAIL y MICROSC_ADMIN_PASSWORD (12 a 128 caracteres) y volvé a iniciar.",
    );
  if (await bootstrap(db))
    console.log("Se creó el primer administrador de Micro SC.");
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
