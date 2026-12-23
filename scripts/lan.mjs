import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
const require = createRequire(import.meta.url);
if (existsSync(".env")) process.loadEnvFile(".env");
const port = process.env.PORT || "3000";
console.log("Usá una red privada. Direcciones para abrir desde el celular");
for (const device of Object.values(networkInterfaces()).flat()) {
  if (device?.family === "IPv4" && !device.internal)
    console.log("http://" + device.address + ":" + port);
}
const proc = spawn(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "start", "-H", "0.0.0.0", "-p", port],
  { stdio: "inherit" },
);
proc.on("exit", (code) => {
  process.exitCode = code || 0;
});
