import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const frontendDir = path.join(rootDir, "frontend");
const backendDir = path.join(rootDir, "backend");
const includeE2E = process.argv.includes("--e2e");

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const pythonCmd = process.env.PYTHON || "python";

function runStep(label, cmd, args, cwd) {
  console.log(`\n=== ${label} ===`);
  const isWinCmd = process.platform === "win32" && cmd.endsWith(".cmd");
  const result = isWinCmd
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", cmd, ...args], {
        cwd,
        stdio: "inherit",
        env: { ...process.env, GEMINI_API_KEY: "" },
      })
    : spawnSync(cmd, args, {
        cwd,
        stdio: "inherit",
        env: { ...process.env, GEMINI_API_KEY: "" },
      });
  if (result.status !== 0) {
    console.error(`\n[FAILED] ${label} (exit code ${result.status ?? 1})`);
    process.exit(result.status ?? 1);
  }
}

runStep("Backend: Ruff lint", pythonCmd, ["-m", "ruff", "check", "."], backendDir);
runStep("Backend: Ruff format check", pythonCmd, ["-m", "ruff", "format", "--check", "."], backendDir);
runStep("Backend: mypy strict typecheck", pythonCmd, ["-m", "mypy", "app"], backendDir);
runStep("Backend: pytest + coverage (>=80%)", pythonCmd, ["-m", "pytest", "tests", "-v", "--cov"], backendDir);

runStep("Frontend: Prettier check", npmCmd, ["run", "format:check"], frontendDir);
runStep("Frontend: ESLint", npmCmd, ["run", "lint"], frontendDir);
runStep("Frontend: TypeScript typecheck", npmCmd, ["run", "typecheck"], frontendDir);
runStep("Frontend: Vitest + coverage (>=80%)", npmCmd, ["run", "test:coverage"], frontendDir);
runStep("Frontend: Production build", npmCmd, ["run", "build"], frontendDir);
runStep("Frontend: Bundle budget check", npmCmd, ["run", "bundle:check"], frontendDir);

if (includeE2E) {
  runStep("Frontend: Playwright E2E + axe", npmCmd, ["run", "test:e2e"], frontendDir);
}

console.log("\nAll verification checks passed.");
