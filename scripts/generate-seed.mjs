// Archivo para abrir el piloto desde MySQL Workbench, sin arrancar la aplicación.
import mysql from "mysql2";
import { writeFileSync } from "node:fs";
import { initialData } from "../server/pilot.mjs";

const rows = initialData().map(
  ([sql, ...values]) =>
    mysql.format(
      sql.replace(/^INSERT OR IGNORE INTO /, "INSERT INTO "),
      values,
    ) + ";",
);
const body = [
  "-- Catálogo inicial de Micro SC. Ejecutar solo en un esquema vacío tras schema.sql.",
  "SET NAMES utf8mb4;",
  "START TRANSACTION;",
  ...rows,
  "COMMIT;",
  "",
].join("\n");
writeFileSync(new URL("../db/mysql/datos.sql", import.meta.url), body);
