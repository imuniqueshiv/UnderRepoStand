import { spawnSync } from "node:child_process";
const result = spawnSync(
  process.execPath,
  ["node_modules/next/dist/bin/next", "build", "--webpack"],
  {
    stdio: "inherit",
    env: { ...process.env, PAGES_BASE_PATH: "/UnderRepoStand" },
  },
);
process.exitCode = result.status ?? 1;
