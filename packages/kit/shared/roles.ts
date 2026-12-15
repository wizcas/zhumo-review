import type { QuestionMeta } from "./types.js";

export const UNCATEGORIZED_ROLE = "未分类";

export interface RoleGroup {
  role: string;
  questions: QuestionMeta[];
  uncategorized: boolean;
}

/** Normalized role label; blank or missing roles belong to the uncategorized group. */
export function roleOf(question: Pick<QuestionMeta, "role">): string {
  const role = question.role?.trim();
  return role && role !== UNCATEGORIZED_ROLE ? role : UNCATEGORIZED_ROLE;
}

/**
 * Group questions by role. Roles with more questions come first; ties sort by
 * name, and 未分类 always stays last.
 */
export function groupQuestionsByRole(
  questions: readonly QuestionMeta[],
): RoleGroup[] {
  const grouped = new Map<string, QuestionMeta[]>();
  for (const question of questions) {
    const role = roleOf(question);
    const existing = grouped.get(role);
    if (existing) existing.push(question);
    else grouped.set(role, [question]);
  }

  return [...grouped.entries()]
    .map(([role, items]) => ({
      role,
      questions: items,
      uncategorized: role === UNCATEGORIZED_ROLE,
    }))
    .sort((a, b) => {
      if (a.uncategorized !== b.uncategorized) {
        return a.uncategorized ? 1 : -1;
      }
      const count = b.questions.length - a.questions.length;
      if (count !== 0) return count;
      return a.role.localeCompare(b.role, "zh-CN");
    });
}
