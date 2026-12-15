import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const packages = [
  {
    name: "zhumo-review",
    dir: "packages/kit",
    required: [
      "package.json",
      "README.md",
      "NOTICE.md",
      "dist/cli.js",
      "dist/index.js",
      "dist/schema.js",
      "app/index.html",
      "app/src/App.tsx",
      "shared/types.ts",
      "templates/scorecard.html.hbs",
      "templates/scorecard.md.hbs",
      "templates/question/question.mdx.hbs",
      "templates/question/scorecard.json.hbs",
    ],
    forbidden: [/^src\//, /\.test\.ts$/, /^scripts\//],
  },
  {
    name: "create-zhumo-review",
    dir: "packages/create",
    required: [
      "package.json",
      "dist/cli.js",
      "template/kit.config.ts",
      "template/README.md",
      "template/questions/README.md",
      "template/.agents/skills/zhumo-question/SKILL.md",
    ],
    forbidden: [/^src\//, /\.test\.ts$/],
  },
];

let failed = false;

for (const pkg of packages) {
  const cwd = path.join(root, pkg.dir);
  const local = JSON.parse(
    fs.readFileSync(path.join(cwd, "package.json"), "utf8"),
  );
  const args = ["pack", "--dry-run", "--json"];
  const result =
    process.platform === "win32"
      ? spawnSync(`npm ${args.join(" ")}`, {
          cwd,
          encoding: "utf8",
          shell: true,
        })
      : spawnSync("npm", args, { cwd, encoding: "utf8" });

  if (result.status !== 0) {
    console.error(`[${pkg.name}] npm pack --dry-run failed:\n${result.stderr}`);
    failed = true;
    continue;
  }

  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch (error) {
    console.error(
      `[${pkg.name}] could not parse npm pack output: ${error.message}`,
    );
    failed = true;
    continue;
  }

  // npm 11 returns an array of pack reports; npm 12 returns an object keyed
  // by package name.
  const packs = Array.isArray(report) ? report : Object.values(report);
  const [pack] = packs;
  if (!pack || pack.name !== pkg.name || pack.version !== local.version) {
    console.error(
      `[${pkg.name}] pack metadata mismatch: expected ${pkg.name}@${local.version}, got ${pack?.name}@${pack?.version}`,
    );
    failed = true;
  }

  const files = new Set((pack?.files ?? []).map((file) => file.path));
  const missing = pkg.required.filter((file) => !files.has(file));
  const unexpected = [...files].filter((file) =>
    pkg.forbidden.some((pattern) => pattern.test(file)),
  );

  if (missing.length > 0) {
    console.error(
      `[${pkg.name}] missing required files:\n  ${missing.join("\n  ")}`,
    );
    failed = true;
  }
  if (unexpected.length > 0) {
    console.error(
      `[${pkg.name}] unexpected files in tarball:\n  ${unexpected.join("\n  ")}`,
    );
    failed = true;
  }
  if (missing.length === 0 && unexpected.length === 0) {
    console.log(`[${pkg.name}] ok (${files.size} files)`);
  }
}

if (failed) process.exit(1);
