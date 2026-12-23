import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync, mkdirSync } from "node:fs";
const docker = (...args) =>
  execFileSync("docker", ["compose", ...args], { stdio: "inherit" });
const secret = () => randomBytes(24).toString("hex");
try {
  if (!existsSync(".env")) {
    writeFileSync(
      ".env",
      [
        "MICRO_DOCKER=1",
        "MICROSC_ADMIN_EMAIL=admin@microsc.local",
        "MICROSC_ADMIN_PASSWORD=" + secret(),
        "MYSQL_HOST=127.0.0.1",
        "MYSQL_PORT=3307",
        "MYSQL_DATABASE=micro_sc",
        "MYSQL_USER=micro_sc",
        "MYSQL_PASSWORD=" + secret(),
        "MYSQL_ROOT_PASSWORD=" + secret(),
        "MYSQL_PUBLIC_KEY=data/public_key.pem",
        "PORT=3000",
        "",
      ].join("\n"),
      { mode: 0o600, flag: "wx" },
    );
  }
  process.loadEnvFile(".env");
  if (process.env.MICRO_DOCKER !== "1")
    throw new Error(
      "Ya existe un .env para un servidor propio. Usá npm run db:init o db:import.",
    );
  mkdirSync("data", { recursive: true });
  docker("up", "-d", "--wait", "mysql");
  docker("cp", "mysql:/var/lib/mysql/public_key.pem", "data/public_key.pem");
  console.log(
    "En el primer inicio local consultá MICROSC_ADMIN_EMAIL y MICROSC_ADMIN_PASSWORD en .env",
  );
  console.log(
    "MySQL está listo en Docker. Podés ejecutar npm run db:init o importar tu base anterior.",
  );
} catch (e) {
  console.error(
    e.code === "ENOENT"
      ? "Abrí Docker Desktop con Compose y volvé a intentar."
      : e.message,
  );
  process.exitCode = 1;
}
