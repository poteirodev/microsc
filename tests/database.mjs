import { database as sqlite } from "../server/sqlite.mjs";
import { randomBytes } from "node:crypto";
import { openMySQL, settings, initSchema } from "../server/mysql.mjs";

export const mysqlTest = process.env.MICRO_TEST_DRIVER === "mysql";

export async function database(path) {
  if (!mysqlTest) return sqlite(path);
  const options = settings();
  options.user = process.env.MYSQL_TEST_USER || options.user;
  options.password = process.env.MYSQL_TEST_PASSWORD || options.password;
  const schema = "microsc_test_" + randomBytes(10).toString("hex");
  const admin = await openMySQL({ ...options, database: undefined });
  let created = false,
    instance;
  const connect = () => openMySQL({ ...options, database: schema });
  const close = async () => {
    try {
      await instance?.close();
      if (created) await admin.query([["DROP DATABASE `" + schema + "`"]]);
    } finally {
      await admin.close();
    }
  };
  try {
    await admin.query([
      ["CREATE DATABASE `" + schema + "` DEFAULT CHARACTER SET utf8mb4"],
    ]);
    created = true;
    instance = await connect();
    await initSchema(instance);
    return {
      query: (ops) => instance.query(ops),
      transaction: (work) => instance.transaction(work),
      close,
      async reopen() {
        await instance.close();
        instance = await connect();
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
}
export async function checkIntegrity(db) {
  if (mysqlTest) {
    const [[row]] = await db.query([
      [
        "SELECT @@foreign_key_checks enabled,(SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()) total,(SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE()) fks",
      ],
    ]);
    if (+row.enabled !== 1 || row.total !== 21 || row.fks !== 36)
      throw Error("Revisar esquema MySQL " + JSON.stringify(row));
  } else {
    const [issues, [count]] = await db.query([
      ["PRAGMA foreign_key_check"],
      [
        "SELECT count(*) total FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'",
      ],
    ]);
    if (issues.length || count.total !== 17)
      throw Error("Revisar integridad SQLite");
  }
}
