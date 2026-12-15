import { describe, expect, it } from "vitest";
import { parseDurationMinutes, timerStorageKey } from "../app/src/lib/timer.js";

describe("parseDurationMinutes", () => {
  it("parses minutes from common duration strings", () => {
    expect(parseDurationMinutes("45 min")).toBe(45);
    expect(parseDurationMinutes("40 分钟")).toBe(40);
    expect(parseDurationMinutes("90")).toBe(90);
  });

  it("converts hours to minutes", () => {
    expect(parseDurationMinutes("1h")).toBe(60);
    expect(parseDurationMinutes("1.5 小时")).toBe(90);
  });

  it("takes the first number from a range", () => {
    expect(parseDurationMinutes("45-60 min")).toBe(45);
    expect(parseDurationMinutes("40~50 分钟")).toBe(40);
  });

  it("falls back and clamps out-of-range values", () => {
    expect(parseDurationMinutes(undefined)).toBe(30);
    expect(parseDurationMinutes("待定")).toBe(30);
    expect(parseDurationMinutes("500 min")).toBe(180);
  });
});

describe("timerStorageKey", () => {
  it("is scoped per question", () => {
    expect(timerStorageKey("async-race")).toBe(
      "zhumo-review:timer:async-race",
    );
    expect(timerStorageKey("a/b")).toBe("zhumo-review:timer:a%2Fb");
  });
});
