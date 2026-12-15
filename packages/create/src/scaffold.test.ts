import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scaffold } from "./scaffold";

const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "create-zhumoben-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("scaffold", () => {
  it("creates a data project with template files and matching dependency range", () => {
    const target = path.join(tempDir(), "My Interviews");
    scaffold(target, "1.2.3");

    const pkg = JSON.parse(
      fs.readFileSync(path.join(target, "package.json"), "utf8"),
    );
    expect(pkg.name).toBe("my-interviews");
    expect(pkg.private).toBe(true);
    expect(pkg.type).toBe("module");
    expect(pkg.scripts).toEqual({
      dev: "zhumoben dev",
      build: "zhumoben build",
      serve: "zhumoben serve",
    });
    expect(pkg.devDependencies).toEqual({ zhumoben: "^1.2.3" });

    for (const file of [
      ".gitignore",
      "kit.config.ts",
      "README.md",
      "questions/README.md",
      "records/.gitkeep",
      ".agents/skills/zhumoben-question/SKILL.md",
    ]) {
      expect(
        fs.existsSync(path.join(target, file)),
        `${file} should exist`,
      ).toBe(true);
    }
  });

  it("merges into an existing package.json without losing fields", () => {
    const target = path.join(tempDir(), "existing");
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(
      path.join(target, "package.json"),
      JSON.stringify({
        name: "custom-name",
        scripts: { dev: "old", lint: "eslint ." },
        devDependencies: { typescript: "^5.0.0" },
        custom: true,
      }),
    );

    scaffold(target, "0.4.0");

    const pkg = JSON.parse(
      fs.readFileSync(path.join(target, "package.json"), "utf8"),
    );
    expect(pkg.name).toBe("custom-name");
    expect(pkg.custom).toBe(true);
    expect(pkg.scripts).toEqual({
      dev: "zhumoben dev",
      build: "zhumoben build",
      serve: "zhumoben serve",
      lint: "eslint .",
    });
    expect(pkg.devDependencies).toEqual({
      typescript: "^5.0.0",
      zhumoben: "^0.4.0",
    });
  });

  it("rejects an existing invalid package.json", () => {
    const target = path.join(tempDir(), "broken");
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, "package.json"), "{ not json");

    expect(() => scaffold(target, "0.1.0")).toThrow(/is not valid JSON/);
  });
});
