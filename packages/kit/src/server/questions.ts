import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import GithubSlugger from "github-slugger";
import { parseFrontmatter, parseScorecard } from "../schema.js";
import type {
  Chapter,
  QuestionFrontmatter,
  QuestionMeta,
  QuestionTestingInfo,
  Scorecard,
} from "../../shared/types.js";
import { stripMarkdown } from "../../shared/score.js";
import { testingInfo } from "./testing.js";

export interface LoadedQuestion {
  id: string;
  dir: string;
  file: string;
  frontmatter: QuestionFrontmatter;
  scorecard: Scorecard;
  chapters: Chapter[];
  body: string;
  testing?: QuestionTestingInfo;
}

export function questionsDir(cwd: string): string {
  return path.join(cwd, "questions");
}

export async function listQuestionIds(cwd: string): Promise<string[]> {
  const dir = questionsDir(cwd);
  if (!fs.existsSync(dir)) return [];
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_") && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(dir, name, "question.mdx")))
    .sort();
}

export async function loadQuestion(cwd: string, id: string): Promise<LoadedQuestion> {
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    throw new Error(`invalid question id "${id}"`);
  }

  const dir = path.join(questionsDir(cwd), id);
  const file = path.join(dir, "question.mdx");
  if (!fs.existsSync(file)) {
    throw new Error(`question "${id}" not found: expected ${file}`);
  }

  const raw = await fs.promises.readFile(file, "utf8");
  const parsed = matter(raw);

  let frontmatter: QuestionFrontmatter;
  try {
    frontmatter = parseFrontmatter(parsed.data) as QuestionFrontmatter;
    validateQuestionLanguages(frontmatter, parsed.content);
  } catch (error) {
    throw new Error(`[${id}] ${(error as Error).message}`);
  }

  const scorecardFile = path.join(dir, "scorecard.json");
  if (!fs.existsSync(scorecardFile)) {
    throw new Error(`question "${id}" is missing scorecard.json`);
  }

  let scorecard: Scorecard;
  try {
    scorecard = parseScorecard(JSON.parse(await fs.promises.readFile(scorecardFile, "utf8")));
  } catch (error) {
    throw new Error(`[${id}] ${(error as Error).message}`);
  }

  return {
    id,
    dir,
    file,
    frontmatter,
    scorecard,
    chapters: extractChapters(parsed.content),
    body: parsed.content,
    testing: await testingInfo(dir),
  };
}

export function toMeta(question: LoadedQuestion): QuestionMeta {
  return {
    ...question.frontmatter,
    id: question.id,
    tags: question.frontmatter.tags ?? [],
    chapters: question.chapters,
    scorecard: question.scorecard,
    testing: question.testing,
  };
}

export async function loadAllQuestions(cwd: string): Promise<LoadedQuestion[]> {
  const ids = await listQuestionIds(cwd);
  const questions: LoadedQuestion[] = [];
  for (const id of ids) {
    questions.push(await loadQuestion(cwd, id));
  }
  return questions;
}

/** Language labels of the <Tab> elements inside the question's <QuestionCard>. */
export function questionStatementLanguages(body: string): string[] {
  const labels = new Set<string>();
  const cardPattern = /<QuestionCard\b[^>]*>([\s\S]*?)<\/QuestionCard>/g;
  const tabPattern = /<Tab\b([^>]*)>/g;
  let card: RegExpExecArray | null;

  while ((card = cardPattern.exec(body)) !== null) {
    let tab: RegExpExecArray | null;
    tabPattern.lastIndex = 0;
    while ((tab = tabPattern.exec(card[1])) !== null) {
      const match =
        /(?:^|\s)label\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*["'`]([^"'`]*)["'`]\s*\})/.exec(
          tab[1],
        );
      const label = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
      if (label) labels.add(label);
    }
  }

  return [...labels];
}

/** A multilingual question statement requires localized title and subtitle for every language. */
export function validateQuestionLanguages(frontmatter: QuestionFrontmatter, body: string): void {
  const languages = questionStatementLanguages(body);
  if (languages.length < 2) return;

  const issues: string[] = [];
  for (const language of languages) {
    if (!frontmatter.titleI18n?.[language]?.trim()) {
      issues.push(`  · missing titleI18n["${language}"]`);
    }
    if (!frontmatter.subtitleI18n?.[language]?.trim()) {
      issues.push(`  · missing subtitleI18n["${language}"]`);
    }
  }
  if (issues.length === 0) return;

  throw new Error(
    `invalid question frontmatter:\n` +
      `  question statement uses languages ${languages.map((label) => `"${label}"`).join(", ")}, ` +
      `but localized title/subtitle data is incomplete:\n${issues.join("\n")}`,
  );
}

/** `## 评定框架` -> { id: "评定框架", title: "评定框架" } — matches rehype-slug. */
export function extractChapters(body: string): Chapter[] {
  const slugger = new GithubSlugger();
  const chapters: Chapter[] = [];
  let inFence = false;

  for (const line of body.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^##\s+(.+?)\s*$/.exec(line);
    if (!match) continue;

    const title = stripMarkdown(match[1]).replace(/\{#[^}]*\}\s*$/, "").trim();
    if (!title) continue;
    chapters.push({ id: slugger.slug(title), title });
  }

  return chapters;
}
