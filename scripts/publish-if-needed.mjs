import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const name = process.argv[2];
if (!name) {
  console.error("usage: node scripts/publish-if-needed.mjs <package-name>");
  process.exit(1);
}

const pkgFile = path.resolve(process.cwd(), "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));

if (pkg.name !== name) {
  console.error(`${pkgFile} is ${pkg.name}, expected ${name}`);
  process.exit(1);
}

const shell = process.platform === "win32";
const spec = `${name}@${pkg.version}`;

const existing = spawnSync("npm", ["view", spec, "version", "--json"], {
  encoding: "utf8",
  shell,
});

if (existing.status === 0 && existing.stdout.trim()) {
  console.log(`${spec} is already published; skipping`);
  process.exit(0);
}

const output = `${existing.stdout ?? ""}\n${existing.stderr ?? ""}`;
if (
  existing.status !== 0 &&
  !/E404|404 Not Found|is not in this registry|No match found/i.test(output)
) {
  console.error(`failed to check ${spec} on npm:\n${output.trim()}`);
  process.exit(existing.status ?? 1);
}

console.log(`publishing ${spec}`);
const published = spawnSync(
  "npm",
  ["publish", "--access", "public", "--provenance"],
  { stdio: "inherit", shell },
);

if (published.status !== 0) {
  process.exit(published.status ?? 1);
}

console.log(`published ${spec}`);
