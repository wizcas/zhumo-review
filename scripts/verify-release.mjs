import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tag = process.argv[2];

if (!tag) {
  console.error("usage: node scripts/verify-release.mjs <tag>");
  process.exit(1);
}

const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
if (!match) {
  console.error(`invalid release tag "${tag}"; expected vX.Y.Z`);
  process.exit(1);
}

const expected = match[1];
const files = [
  "package.json",
  "packages/kit/package.json",
  "packages/create/package.json",
];
let failed = false;

for (const relative of files) {
  const file = path.join(root, relative);
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  if (pkg.version !== expected) {
    console.error(
      `version mismatch: ${relative} has ${pkg.version}, tag ${tag} expects ${expected}`,
    );
    failed = true;
  }
}

if (failed) process.exit(1);

console.log(
  `release ${tag}: root, zhumo-review and create-zhumo-review are all at ${expected}`,
);
