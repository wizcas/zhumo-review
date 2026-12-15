#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scaffold } from "./scaffold.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));

function ownVersion(): string {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"),
  ) as {
    version?: string;
  };
  if (!pkg.version) {
    throw new Error(`package.json at ${pkgRoot} is missing a version`);
  }
  return pkg.version;
}

function main(): void {
  const target = path.resolve(process.cwd(), process.argv[2] ?? ".");
  scaffold(target, ownVersion());

  console.log(
    `\n  zhumoben data project created in ${target}\n\n` +
      `  next:\n` +
      `    cd ${path.relative(process.cwd(), target) || "."}\n` +
      `    pnpm install\n` +
      `    pnpm dev        # http://localhost:5901\n\n` +
      `  then add questions with:\n` +
      `    npx zhumoben new-question my-question\n` +
      `    npx zhumoben check my-question\n` +
      `  or ask your agent to use .agents/skills/zhumoben-question/SKILL.md\n`,
  );
}

try {
  main();
} catch (error) {
  console.error(`\n[create-zhumoben] ${(error as Error).message}\n`);
  process.exit(1);
}
