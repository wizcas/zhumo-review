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
