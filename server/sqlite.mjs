import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
export function database(path = ":memory:") {
  const sql = new DatabaseSync(path);
  sql.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
  const dir = new URL("../drizzle/", import.meta.url);
  const scripts = readdirSync(dir)
    .filter((n) => n.endsWith(".sql"))
    .sort();
  const version = sql.prepare("PRAGMA user_version").get().user_version;
  for (let i = version; i < scripts.length; i++) {
    const migration = readFileSync(new URL(scripts[i], dir), "utf8");
    sql.exec(
      "BEGIN;" + migration + "\n;PRAGMA user_version=" + (i + 1) + ";COMMIT;",
    );
  }
  const query = async (ops) => {
    sql.exec("BEGIN");
    try {
      const result = ops.map(([statement, ...args]) =>
        sql.prepare(statement).all(...args),
      );
      sql.exec("COMMIT");
      return result;
    } catch (e) {
      sql.exec("ROLLBACK");
      throw e;
    }
  };
  return { query, close: () => sql.close() };
}
