import { describe, expect, it } from "vitest";
import {
  groupQuestionsByRole,
  roleOf,
  UNCATEGORIZED_ROLE,
} from "../shared/roles.js";
import type { QuestionMeta } from "../shared/types.js";
import { parseFrontmatter } from "./schema.js";

function question(id: string, role?: string): QuestionMeta {
  return {
    id,
    title: id,
    role,
    tags: [],
    chapters: [],
    scorecard: { version: 1, max: 100, groups: [], bands: [] },
  };
}

describe("question role frontmatter", () => {
  it("trims a role and treats blank values as unset", () => {
    expect(parseFrontmatter({ title: "t", role: "  前端工程师  " }).role).toBe(
      "前端工程师",
    );
    expect(parseFrontmatter({ title: "t", role: "   " }).role).toBeUndefined();
    expect(parseFrontmatter({ title: "t" }).role).toBeUndefined();
  });

  it("rejects a non-string role", () => {
    expect(() =>
      parseFrontmatter({ title: "t", role: ["前端工程师"] }),
    ).toThrow(/invalid question frontmatter/);
    expect(() => parseFrontmatter({ title: "t", role: 1 })).toThrow(
      /invalid question frontmatter/,
    );
  });
});

describe("groupQuestionsByRole", () => {
  it("normalizes missing, blank and 未分类 roles into one group", () => {
    expect(roleOf(question("a"))).toBe(UNCATEGORIZED_ROLE);
    expect(roleOf(question("b", "  "))).toBe(UNCATEGORIZED_ROLE);
    expect(roleOf(question("c", " 未分类 "))).toBe(UNCATEGORIZED_ROLE);
    expect(roleOf(question("d", " 后端工程师 "))).toBe("后端工程师");
  });

  it("groups by role, sorts by count, then name, with 未分类 last", () => {
    const questions = [
      question("a", "Zeta"),
      question("b", "Alpha"),
      question("c"),
      question("d", "Alpha"),
      question("e", "未分类"),
      question("f", "Zeta"),
      question("g", "Alpha"),
      question("h", "Zeta"),
      question("i", ""),
    ];

    const groups = groupQuestionsByRole(questions);

    expect(groups.map((group) => group.role)).toEqual([
      "Alpha",
      "Zeta",
      UNCATEGORIZED_ROLE,
    ]);
    expect(
      groups.map((group) => group.questions.map((item) => item.id)),
    ).toEqual([
      ["b", "d", "g"],
      ["a", "f", "h"],
      ["c", "e", "i"],
    ]);
    expect(groups.at(-1)?.uncategorized).toBe(true);
    expect(groups.flatMap((group) => group.questions)).toHaveLength(
      questions.length,
    );
  });
});
