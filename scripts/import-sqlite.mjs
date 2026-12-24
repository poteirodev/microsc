import { DatabaseSync } from "node:sqlite";
import { openMySQL, initSchema } from "../server/mysql.mjs";
import { prepare, read } from "../server/read.mjs";
import { existsSync } from "node:fs";

const file = process.argv[2] || "data/micro.sqlite";
if (!existsSync(file))
  throw Error(
    "Indicá una copia de la base SQLite anterior. Por ejemplo, npm run db:import -- data/micro.sqlite",
  );
const old = new DatabaseSync(file, { readOnly: true });
const db = await openMySQL();
const tables =
  "USUARIO ADMINISTRADOR CONDUCTOR PASAJERO ESTUDIANTE LINEA PARADA RECORRIDO DETALLE_RECORRIDO HORARIO TARIFA MICRO REPORTE DENUNCIA_COBRO INCIDENTE VIAJE TRANSBORDO TRAZADO".split(
    " ",
  );
try {
  old.exec("BEGIN");
  if (
    old.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
    old.prepare("PRAGMA foreign_key_check").all().length
  )
    throw Error("La base de origen contiene errores de integridad.");
  const existing = old
    .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
    .all()
    .map((r) => r.name);
  const source = tables.filter((t) => existing.includes(t));
  if (
    ![15, 17, 18].includes(source.length) ||
    !tables.slice(0, 15).every((t) => source.includes(t)) ||
    !old.prepare("SELECT 1 FROM LINEA LIMIT 1").get()
  )
    throw Error(
      "Se necesita una base Micro SC con el catálogo de la versión anterior.",
    );
  await initSchema(db);
  const used = await db.query(
    tables.map((t) => ["SELECT 1 FROM `" + t + "` LIMIT 1"]),
  );
  if (used.some((rows) => rows.length))
    throw Error(
      "La base MySQL ya contiene datos. Usá una base vacía para importar.",
    );
  const commands = [];
  for (const t of source) {
    const rows = old.prepare('SELECT * FROM "' + t + '"').all();
    const cols = Object.keys(rows[0] || {});
    if (cols.some((c) => !/^[a-z_]+$/.test(c)))
      throw Error("Columnas de origen desconocidas");
    if (!rows.length) continue;
    const prefix =
      "INSERT INTO `" + t + "` (`" + cols.join("`,`") + "`) VALUES ";
    for (let i = 0; i < rows.length; i += 100) {
      const part = rows.slice(i, i + 100);
      commands.push([
        prefix +
          part.map(() => "(" + cols.map(() => "?").join(",") + ")").join(","),
        ...part.flatMap((row) => cols.map((c) => row[c])),
      ]);
    }
  }
  await db.query(commands);
  await prepare(db.query);
  const d = await read(db.query);
  console.log(
    "Importación terminada · " +
      d.lines.length +
      " líneas · " +
      d.stops.length +
      " paradas · " +
      d.reports.length +
      " reportes.",
  );
} catch (e) {
  console.error("No se completó la importación.", e.code || e.message);
  process.exitCode = 1;
} finally {
  old.close();
  await db.close();
}
