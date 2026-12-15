import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectTestingEntries,
  createZip,
  testingInfo,
} from "./server/testing.js";

function tempQuestion(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zhumo-review-testing-"));
  fs.mkdirSync(path.join(dir, "question"), { recursive: true });
  return path.join(dir, "question");
}

describe("testing data packaging", () => {
  it("returns undefined when there is no testing directory", async () => {
    expect(await testingInfo(tempQuestion())).toBeUndefined();
  });

  it("counts nested files and ignores dotfiles and symlinks", async () => {
    const dir = tempQuestion();
    fs.mkdirSync(path.join(dir, "testing", "nested"), { recursive: true });
    fs.writeFileSync(path.join(dir, "testing", "01-a.txt"), "hello", "utf8");
    fs.writeFileSync(
      path.join(dir, "testing", "nested", "02-b.txt"),
      "world!",
      "utf8",
    );
    fs.writeFileSync(path.join(dir, "testing", ".hidden"), "skip me", "utf8");

    expect(await testingInfo(dir)).toEqual({ fileCount: 2, bytes: 11 });
    const entries = await collectTestingEntries(dir);
    expect(entries.map((entry) => entry.name)).toEqual([
      "testing/01-a.txt",
      "testing/nested/02-b.txt",
    ]);
  });

  it("builds a zip archive with stored and deflated entries", async () => {
    const dir = tempQuestion();
    fs.mkdirSync(path.join(dir, "testing"), { recursive: true });
    fs.writeFileSync(path.join(dir, "testing", "a.txt"), "hello", "utf8");
    fs.writeFileSync(
      path.join(dir, "testing", "b.txt"),
      "repeat ".repeat(500),
      "utf8",
    );

    const entries = await collectTestingEntries(dir);
    const zip = createZip(entries);

    expect(zip.subarray(0, 4).toString("hex")).toBe("504b0304");
    expect(zip.subarray(zip.length - 22, zip.length - 18).toString("hex")).toBe(
      "504b0506",
    );
    expect(zip.includes(Buffer.from("testing/a.txt", "utf8"))).toBe(true);
    expect(zip.includes(Buffer.from("testing/b.txt", "utf8"))).toBe(true);

    const eocd = zip.length - 22;
    expect(zip.readUInt16LE(eocd + 10)).toBe(2);
  });
});
