import mysql from "mysql2/promise";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const env = resolve(process.cwd(), ".env");
if (existsSync(env)) process.loadEnvFile(env);

// Render permite variables multilínea y archivos secretos. También sirve una ruta local.
function publicMaterial(value) {
  return value.trim().startsWith("-----BEGIN ")
    ? value.trim().replace(/\\n/g, "\n")
    : readFileSync(value);
}

export function settings() {
  const {
    MYSQL_HOST: host = "127.0.0.1",
    MYSQL_PORT: port = "3306",
    MYSQL_DATABASE: database = "micro_sc",
    MYSQL_USER: user = "micro_sc",
    MYSQL_PASSWORD: password,
  } = process.env;
  if (
    !password ||
    !user ||
    !/^[a-zA-Z0-9_]{1,64}$/.test(database) ||
    !/^\d+$/.test(port) ||
    +port < 1 ||
    +port > 65535
  )
    throw new Error(
      "Completá .env con los datos de MySQL o ejecutá npm run db:docker. Revisá el README.",
    );
  const ca = process.env.MYSQL_SSL_CA;
  const key = process.env.MYSQL_PUBLIC_KEY;
  const remote = !["localhost", "127.0.0.1", "::1"].includes(host);
  const ssl =
    process.env.MYSQL_SSL?.toLowerCase() || (ca || remote ? "true" : "false");
  if (!["true", "false"].includes(ssl))
    throw new Error("MYSQL_SSL debe ser true o false.");
  if (ssl === "false" && ca)
    throw new Error("Para usar MYSQL_SSL_CA activá MYSQL_SSL.");
  if (ssl === "false" && remote && !key)
    throw new Error(
      "Para MySQL remoto usá TLS o configurá la clave pública de la instancia privada.",
    );
  const security =
    ssl === "true"
      ? {
          ssl: {
            ...(ca ? { ca: publicMaterial(ca) } : {}),
            rejectUnauthorized: true,
            verifyIdentity: true,
          },
        }
      : key
        ? { serverPublicKey: publicMaterial(key) }
        : {};
  return {
    ...security,
    host,
    port: +port,
    user,
    password,
    database,
    charset: "utf8mb4",
    dateStrings: true,
    decimalNumbers: true,
    timezone: "Z",
    connectTimeout: 10000,
  };
}

export async function initSchema(db) {
  const schema = readFileSync(
    resolve(process.cwd(), "db/mysql/schema.sql"),
    "utf8",
  );
  // DDL solo en la instalación. No se borran ni se vacían tablas.
  for (const sql of schema
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean))
    await db.query([[sql]]);
}

export async function openMySQL(options = settings()) {
  const pool = mysql.createPool({
    ...options,
    connectionLimit: 4,
    multipleStatements: true,
  });
  const transaction = async (work) => {
    const connection = await pool.getConnection();
    try {
      // El modo estricto convierte una versión de viaje inválida en un rollback.
      await connection.query(
        "SET SESSION sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION,ONLY_FULL_GROUP_BY', time_zone='+00:00'",
      );
      await connection.beginTransaction();
      const query = async (ops) => {
        const results = [];
        for (const [sql, ...args] of ops) {
          // La carga inicial comparte la lista de filas con la demo D1.
          // En MySQL los duplicados deben fallar, sin ignorar errores de integridad.
          const statement = sql.replace(
            /^INSERT OR IGNORE INTO /,
            "INSERT INTO ",
          );
          const [rows] = await connection.execute(statement, args);
          results.push(Array.isArray(rows) ? rows : []);
        }
        return results;
      };
      // Un solo viaje de red para los SELECT constantes del catálogo.
      // Los datos variables siguen pasando por execute con parámetros.
      query.catalog = async (staticReads) => {
        if (
          staticReads.some(
            (op) =>
              op.length !== 1 || !/^SELECT /i.test(op[0]) || /[;?]/.test(op[0]),
          )
        )
          throw Error("Consulta no estática");
        const [rows] = await connection.query(
          staticReads.map((op) => op[0]).join(";\n"),
        );
        return rows;
      };
      const value = await work(query);
      await connection.commit();
      return value;
    } catch (error) {
      await connection.rollback();
      if (
        error.code === "ER_BAD_NULL_ERROR" &&
        /'version'|'micro_inicial'/.test(error.message)
      )
        throw new Error("VIAJE.version en conflicto");
      if (
        error.code === "ER_DUP_ENTRY" &&
        /VIAJE_sesion_activa_unique|TRANSBORDO_viaje_pendiente_unique/.test(
          error.message,
        )
      )
        throw new Error("VIAJE.sesion_activa en conflicto");
      throw error;
    } finally {
      connection.release();
    }
  };
  const query = (ops) => transaction((run) => run(ops));
  return { transaction, query, close: () => pool.end() };
}
