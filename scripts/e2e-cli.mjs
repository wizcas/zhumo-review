import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const createCli = path.join(root, "packages/create/dist/cli.js");
const kitCli = path.join(root, "packages/kit/dist/cli.js");

for (const file of [createCli, kitCli]) {
  if (!fs.existsSync(file)) {
    console.error(`missing build output ${file}; run "pnpm build" first`);
    process.exit(1);
  }
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(
      `command failed: node ${args.join(" ")}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
    );
  }
  return result;
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "zhumoben-e2e-"));
const project = path.join(temp, "e2e-project");

try {
  const createPkg = JSON.parse(
    fs.readFileSync(path.join(root, "packages/create/package.json"), "utf8"),
  );
  const kitPkg = JSON.parse(
    fs.readFileSync(path.join(root, "packages/kit/package.json"), "utf8"),
  );

  run([createCli, project], temp);

  const generated = JSON.parse(
    fs.readFileSync(path.join(project, "package.json"), "utf8"),
  );
  if (generated.devDependencies?.zhumoben !== `^${createPkg.version}`) {
    throw new Error(
      `create-zhumoben generated ${generated.devDependencies?.zhumoben}, expected ^${createPkg.version}`,
    );
  }
  if (
    !fs.existsSync(
      path.join(project, ".agents/skills/zhumoben-question/SKILL.md"),
    )
  ) {
    throw new Error("create-zhumoben did not scaffold the bundled agent skill");
  }

  const version = run([kitCli, "--version"], project).stdout.trim();
  if (version !== kitPkg.version) {
    throw new Error(
      `zhumoben --version returned ${version}, expected ${kitPkg.version}`,
    );
  }

  run([kitCli, "new-question", "smoke"], project);
  const checked = run([kitCli, "check", "smoke"], project);
  if (
    !checked.stdout.includes("ok") ||
    !checked.stdout.includes("questions/smoke")
  ) {
    throw new Error(`unexpected check output:\n${checked.stdout}`);
  }

  for (const file of [
    "questions/smoke/question.mdx",
    "questions/smoke/scorecard.json",
  ]) {
    if (!fs.existsSync(path.join(project, file))) {
      throw new Error(`new-question did not create ${file}`);
    }
  }

  console.log(
    `CLI e2e ok (create-zhumoben@${createPkg.version} + zhumoben@${kitPkg.version})`,
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
