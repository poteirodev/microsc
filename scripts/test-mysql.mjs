import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
const files = readdirSync("tests")
  .filter((s) => s.endsWith(".test.mjs") || s.endsWith(".mysql.mjs"))
  .map((s) => "tests/" + s);
const result = spawnSync(
  process.execPath,
  ["--test", "--test-concurrency=1", ...files],
  { env: { ...process.env, MICRO_TEST_DRIVER: "mysql" }, stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
