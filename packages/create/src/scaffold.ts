import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface PackageJson {
  name?: string;
  private?: boolean;
  type?: string;
  scripts?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: unknown;
}

const templateDir = fileURLToPath(new URL("../template", import.meta.url));

const GITIGNORE = `node_modules/
dist/
*.log
`;

function write(file: string, content: string, overwrite = false): void {
  if (!overwrite && fs.existsSync(file)) return;
  fs.writeFileSync(file, content, "utf8");
}

export function scaffold(target: string, version: string): string {
  if (!fs.existsSync(templateDir)) {
    throw new Error(
      `template is missing at ${templateDir}; the package is broken`,
    );
  }

  fs.mkdirSync(target, { recursive: true });

  // Copy the static template (kit.config.ts, README, questions/README).
  for (const entry of fs.readdirSync(templateDir)) {
    fs.cpSync(path.join(templateDir, entry), path.join(target, entry), {
      recursive: true,
      force: false,
    });
  }

  fs.mkdirSync(path.join(target, "records"), { recursive: true });
  write(path.join(target, "records", ".gitkeep"), "");
  write(path.join(target, ".gitignore"), GITIGNORE);

  const name =
    path
      .basename(target)
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .toLowerCase() || "interview-data";
  const pkgFile = path.join(target, "package.json");

  let pkg: PackageJson = {
    name,
    private: true,
    type: "module",
    scripts: {},
  };

  if (fs.existsSync(pkgFile)) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8")) as PackageJson;
    } catch (error) {
      throw new Error(`${pkgFile} exists but is not valid JSON`, {
        cause: error,
      });
    }
  }

  pkg.scripts = {
    ...(pkg.scripts ?? {}),
    dev: "zhumoben dev",
    build: "zhumoben build",
    serve: "zhumoben serve",
  };
  pkg.devDependencies = {
    ...(pkg.devDependencies ?? {}),
    zhumoben: `^${version}`,
  };

  fs.writeFileSync(pkgFile, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
  return name;
}
