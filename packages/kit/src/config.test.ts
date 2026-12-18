import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadConfig, validateConfig } from "./server/config.js";

const dirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zhumo-config-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  while (dirs.length > 0) {
    fs.rmSync(dirs.pop()!, { recursive: true, force: true });
  }
});

describe("kit config repoUrl", () => {
  it("trims and accepts a valid http(s) URL", () => {
    expect(
      validateConfig(
        { repoUrl: "  https://github.com/wizcas/compass-interview " },
        "kit.config.ts",
      ),
    ).toEqual({ repoUrl: "https://github.com/wizcas/compass-interview" });
  });

  it("treats an empty repoUrl as not configured", () => {
    expect(
      validateConfig({ repoUrl: "   " }, "kit.config.ts").repoUrl,
    ).toBeUndefined();
  });

  it.each([
    "javascript:alert(1)",
    "github.com/wizcas/compass-interview",
    "ftp://example.com/repo",
  ])("rejects invalid repoUrl %s", (repoUrl) => {
    expect(() => validateConfig({ repoUrl }, "kit.config.ts")).toThrow(
      '"repoUrl" must be a valid http(s) URL',
    );
  });

  it("loads repoUrl from kit.config.json", async () => {
    const dir = tempDir();
    fs.writeFileSync(
      path.join(dir, "kit.config.json"),
      JSON.stringify({
        title: "Demo",
        repoUrl: "https://github.com/acme/demo",
      }),
    );

    await expect(loadConfig(dir)).resolves.toMatchObject({
      title: "Demo",
      repoUrl: "https://github.com/acme/demo",
    });
  });

  it("reports invalid repoUrl with the config file name", async () => {
    const dir = tempDir();
    fs.writeFileSync(
      path.join(dir, "kit.config.json"),
      JSON.stringify({ repoUrl: "javascript:alert(1)" }),
    );

    await expect(loadConfig(dir)).rejects.toThrow(
      'kit.config.json: "repoUrl" must be a valid http(s) URL',
    );
  });
});

describe("kit config version", () => {
  it("normalizes explicit versions and strips a leading v", () => {
    expect(validateConfig({ version: " v1.2.3 " }, "kit.config.ts")).toEqual({
      version: "1.2.3",
    });
    expect(validateConfig({ version: "   " }, "kit.config.ts")).toEqual({});
    expect(() =>
      validateConfig({ version: 42 as unknown as string }, "kit.config.ts"),
    ).toThrow('"version" must be a non-empty string');
  });

  it("reads version from the project package.json", async () => {
    const dir = tempDir();
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "demo", version: "1.0.1" }),
    );

    await expect(loadConfig(dir)).resolves.toEqual({ version: "1.0.1" });
  });

  it("prefers an explicit version over package.json", async () => {
    const dir = tempDir();
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ version: "1.0.1" }),
    );
    fs.writeFileSync(
      path.join(dir, "kit.config.json"),
      JSON.stringify({ version: "v2.0.0" }),
    );

    await expect(loadConfig(dir)).resolves.toMatchObject({
      version: "2.0.0",
    });
  });

  it("ignores missing, unreadable or versionless package.json files", async () => {
    const missing = tempDir();
    await expect(loadConfig(missing)).resolves.toEqual({});

    const malformed = tempDir();
    fs.writeFileSync(path.join(malformed, "package.json"), "{not json");
    await expect(loadConfig(malformed)).resolves.toEqual({});

    const versionless = tempDir();
    fs.writeFileSync(
      path.join(versionless, "package.json"),
      JSON.stringify({ private: true }),
    );
    await expect(loadConfig(versionless)).resolves.toEqual({});
  });
});
