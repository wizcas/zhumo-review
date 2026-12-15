import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readRecord, writeRecord } from "./server/records.js";
import type { ScoreRecord } from "../shared/types.js";

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "zhumo-review-records-"));
}

const base: ScoreRecord = {
  schemaVersion: 1,
  questionId: "demo",
  questionTitle: "演示",
  candidate: "张三",
  interviewer: "李四",
  date: "2026-11-14",
  time: "14:30",
  scores: { impl: { score: 80, note: "ok" } },
  notes: { pros: "", cons: "", questions: "" },
  createdAt: "2026-11-14T06:30:00.000Z",
  updatedAt: "2026-11-14T06:30:00.000Z",
};

describe("record normalization", () => {
  it("persists observation checks and manual fields", async () => {
    const cwd = tempDir();
    const result = await writeRecord(cwd, null, {
      ...base,
      checks: { restate: true, "blind-ai": false },
      manual: { quote: "先复述题目", empty: "" },
    });
    const loaded = await readRecord(cwd, result.id);
    expect(loaded.checks).toEqual({ restate: true });
    expect(loaded.manual).toEqual({ quote: "先复述题目", empty: "" });
  });

  it("fills empty checks and manual maps for legacy records", async () => {
    const cwd = tempDir();
    const result = await writeRecord(cwd, null, base);
    const file = path.join(cwd, "records", `${result.id}.json`);
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Record<
      string,
      unknown
    >;
    delete raw.checks;
    delete raw.manual;
    fs.writeFileSync(file, JSON.stringify(raw), "utf8");

    const loaded = await readRecord(cwd, result.id);
    expect(loaded.checks).toEqual({});
    expect(loaded.manual).toEqual({});
  });
});
