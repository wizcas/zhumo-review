import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import GithubSlugger from "github-slugger";
import {
  parseBaseScorecard,
  parseFrontmatter,
  parseModuleManifest,
  parseModuleScorecard,
} from "../schema.js";
import {
  isLanguageCode,
  lookupLocalizedText,
  normalizeLanguageCode,
} from "../../shared/i18n.js";
import type {
  AttachedModuleMeta,
  Chapter,
  ModuleManifest,
  ModuleScorecard,
  QuestionFrontmatter,
  QuestionLanguageTab,
  QuestionMeta,
  QuestionTestingInfo,
  Scorecard,
} from "../../shared/types.js";
import { stripMarkdown } from "../../shared/score.js";
import { testingInfo } from "./testing.js";

export interface LoadedModule {
  id: string;
  dir: string;
  file: string;
  manifest: ModuleManifest;
  scorecard?: ModuleScorecard;
  chapters: Chapter[];
  body: string;
}

export interface LoadedQuestion {
  id: string;
  dir: string;
  file: string;
  frontmatter: QuestionFrontmatter;
  /** Effective scorecard: this question's groups plus attached scored modules. */
  scorecard: Scorecard;
  /** Shared modules automatically attached by the question's tags or id. */
  modules: LoadedModule[];
  chapters: Chapter[];
  body: string;
  testing?: QuestionTestingInfo;
}

export function questionsDir(cwd: string): string {
  return path.join(cwd, "questions");
}

export function modulesDir(cwd: string): string {
  return path.join(cwd, "modules");
}

export async function listQuestionIds(cwd: string): Promise<string[]> {
  const dir = questionsDir(cwd);
  if (!fs.existsSync(dir)) return [];
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith("_") &&
        !entry.name.startsWith("."),
    )
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(dir, name, "question.mdx")))
    .sort();
}

export async function listModuleIds(cwd: string): Promise<string[]> {
  const dir = modulesDir(cwd);
  if (!fs.existsSync(dir)) return [];
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isDirectory() &&
        !entry.name.startsWith("_") &&
        !entry.name.startsWith("."),
    )
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(dir, name, "module.json")))
    .sort();
}

export async function loadModule(
  cwd: string,
  id: string,
): Promise<LoadedModule> {
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    throw new Error(`invalid module id "${id}"`);
  }

  const dir = path.join(modulesDir(cwd), id);
  const manifestFile = path.join(dir, "module.json");
  if (!fs.existsSync(manifestFile)) {
    throw new Error(`module "${id}" not found: expected ${manifestFile}`);
  }

  let manifest: ModuleManifest;
  try {
    manifest = parseModuleManifest(
      JSON.parse(await fs.promises.readFile(manifestFile, "utf8")),
    );
    if (manifest.id !== id) {
      throw new Error(
        `manifest id "${manifest.id}" does not match folder "${id}"`,
      );
    }
  } catch (error) {
    throw new Error(`[module:${id}] ${(error as Error).message}`, {
      cause: error,
    });
  }

  const file = path.join(dir, "content.mdx");
  if (!fs.existsSync(file)) {
    throw new Error(`module "${id}" is missing content.mdx`);
  }

  let scorecard: ModuleScorecard | undefined;
  if (manifest.kind === "scored") {
    const scorecardFile = path.join(dir, "scorecard.json");
    if (!fs.existsSync(scorecardFile)) {
      throw new Error(`scored module "${id}" is missing scorecard.json`);
    }
    try {
      scorecard = parseModuleScorecard(
        JSON.parse(await fs.promises.readFile(scorecardFile, "utf8")),
      );
    } catch (error) {
      throw new Error(`[module:${id}] ${(error as Error).message}`, {
        cause: error,
      });
    }
  }

  const body = await fs.promises.readFile(file, "utf8");
  return {
    id,
    dir,
    file,
    manifest,
    ...(scorecard ? { scorecard } : {}),
    chapters: extractChapters(matter(body).content),
    body: matter(body).content,
  };
}

export async function loadAllModules(cwd: string): Promise<LoadedModule[]> {
  const ids = await listModuleIds(cwd);
  const modules: LoadedModule[] = [];
  for (const id of ids) {
    modules.push(await loadModule(cwd, id));
  }
  return modules;
}

function moduleAttachesToQuestion(
  module: LoadedModule,
  id: string,
  tags: string[],
): boolean {
  const attach = module.manifest.attach;
  if (!attach) return false;
  const byId = (attach.questionIds ?? []).includes(id);
  const byTag = (attach.tags ?? []).some((tag) => tags.includes(tag));
  return byId || byTag;
}

function mergeScorecard(
  base: Scorecard,
  modules: LoadedModule[],
  questionId: string,
): Scorecard {
  const scored = modules.filter((module) => module.manifest.kind === "scored");
  const groups = [
    ...base.groups,
    ...scored.flatMap((module) => module.scorecard?.groups ?? []),
  ];

  const groupIds = new Set<string>();
  const itemIds = new Set<string>();
  let sum = 0;
  for (const group of groups) {
    if (groupIds.has(group.id)) {
      throw new Error(
        `[${questionId}] duplicate score group id "${group.id}" after attaching modules`,
      );
    }
    groupIds.add(group.id);
    for (const item of group.items) {
      if (itemIds.has(item.id)) {
        throw new Error(
          `[${questionId}] duplicate score item id "${item.id}" after attaching modules`,
        );
      }
      itemIds.add(item.id);
      sum += item.max;
    }
  }

  if (sum !== base.max) {
    const attached = scored.map((module) => module.id).join(", ");
    throw new Error(
      `[${questionId}] score items add up to ${sum}, but "max" is ${base.max}` +
        (attached ? ` (attached scored modules: ${attached})` : ""),
    );
  }

  return { ...base, groups };
}

async function loadQuestionWithModules(
  cwd: string,
  id: string,
  modules: LoadedModule[],
): Promise<LoadedQuestion> {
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
    throw new Error(`[${id}] ${(error as Error).message}`, { cause: error });
  }

  const scorecardFile = path.join(dir, "scorecard.json");
  if (!fs.existsSync(scorecardFile)) {
    throw new Error(`question "${id}" is missing scorecard.json`);
  }

  let baseScorecard: Scorecard;
  try {
    baseScorecard = parseBaseScorecard(
      JSON.parse(await fs.promises.readFile(scorecardFile, "utf8")),
    );
  } catch (error) {
    throw new Error(`[${id}] ${(error as Error).message}`, { cause: error });
  }

  const tags = frontmatter.tags ?? [];
  const attached = modules.filter((module) =>
    moduleAttachesToQuestion(module, id, tags),
  );
  const scorecard = mergeScorecard(baseScorecard, attached, id);

  return {
    id,
    dir,
    file,
    frontmatter,
    scorecard,
    modules: attached,
    chapters: extractChapters(parsed.content),
    body: parsed.content,
    testing: await testingInfo(dir),
  };
}

export async function loadQuestion(
  cwd: string,
  id: string,
): Promise<LoadedQuestion> {
  return loadQuestionWithModules(cwd, id, await loadAllModules(cwd));
}

export function toMeta(question: LoadedQuestion): QuestionMeta {
  const modules: AttachedModuleMeta[] = question.modules.map((module) => ({
    id: module.id,
    title: module.manifest.title,
    kind: module.manifest.kind,
    ...(module.manifest.collapsed !== undefined
      ? { collapsed: module.manifest.collapsed }
      : {}),
    chapters: module.chapters,
  }));

  return {
    ...question.frontmatter,
    id: question.id,
    tags: question.frontmatter.tags ?? [],
    chapters: question.chapters,
    statementLanguages: questionStatementLanguageTabs(question.body).map(
      (tab) => ({
        label: tab.label,
        ...(tab.lang && isLanguageCode(tab.lang)
          ? { lang: normalizeLanguageCode(tab.lang) }
          : {}),
      }),
    ),
    scorecard: question.scorecard,
    ...(modules.length > 0 ? { modules } : {}),
    testing: question.testing,
  };
}

export async function loadAllQuestions(cwd: string): Promise<LoadedQuestion[]> {
  const [ids, modules] = await Promise.all([
    listQuestionIds(cwd),
    loadAllModules(cwd),
  ]);
  const questions: LoadedQuestion[] = [];
  for (const id of ids) {
    questions.push(await loadQuestionWithModules(cwd, id, modules));
  }
  return questions;
}

function tabAttr(attrs: string, name: string): string {
  const re = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{\\s*["'\`]([^"'\`]*)["'\`]\\s*\\})`,
  );
  const match = re.exec(attrs);
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}

/** <Tab label="…" lang="…"> elements inside the question's <QuestionCard> blocks. */
export function questionStatementLanguageTabs(
  body: string,
): QuestionLanguageTab[] {
  const tabs: QuestionLanguageTab[] = [];
  const seen = new Set<string>();
  const cardPattern = /<QuestionCard\b[^>]*>([\s\S]*?)<\/QuestionCard>/g;
  const tabPattern = /<Tab\b([^>]*)>/g;
  let card: RegExpExecArray | null;

  while ((card = cardPattern.exec(body)) !== null) {
    let tab: RegExpExecArray | null;
    tabPattern.lastIndex = 0;
    while ((tab = tabPattern.exec(card[1])) !== null) {
      const label = tabAttr(tab[1], "label");
      const lang = tabAttr(tab[1], "lang");
      const key = `${label}\u0000${lang}`;
      if (seen.has(key)) continue;
      seen.add(key);
      tabs.push({ label, lang });
    }
  }

  return tabs;
}

/** Normalized i18n language codes declared by <Tab lang="…"> in the question statement. */
export function questionStatementLanguages(body: string): string[] {
  const languages = new Set<string>();
  for (const tab of questionStatementLanguageTabs(body)) {
    if (tab.lang && isLanguageCode(tab.lang)) {
      languages.add(normalizeLanguageCode(tab.lang));
    }
  }
  return [...languages];
}

/** A multilingual question statement requires localized title and subtitle for every language code. */
export function validateQuestionLanguages(
  frontmatter: QuestionFrontmatter,
  body: string,
): void {
  const tabs = questionStatementLanguageTabs(body);
  if (tabs.length < 2) return;

  const issues: string[] = [];
  const languages = new Set<string>();

  for (const tab of tabs) {
    if (!tab.lang) {
      issues.push(
        `  · <Tab label="${tab.label}"> is missing lang="…" (e.g. lang="zh", lang="en")`,
      );
    } else if (!isLanguageCode(tab.lang)) {
      issues.push(
        `  · <Tab label="${tab.label}"> has invalid lang="${tab.lang}" (use a code such as "zh" or "en")`,
      );
    } else {
      languages.add(normalizeLanguageCode(tab.lang));
    }
  }

  for (const language of languages) {
    if (!lookupLocalizedText(frontmatter.titleI18n, language)?.trim()) {
      issues.push(`  · missing titleI18n["${language}"]`);
    }
    if (!lookupLocalizedText(frontmatter.subtitleI18n, language)?.trim()) {
      issues.push(`  · missing subtitleI18n["${language}"]`);
    }
  }
  if (issues.length === 0) return;

  throw new Error(
    `invalid question frontmatter:\n` +
      `  question statement uses languages ${[...languages].map((code) => `"${code}"`).join(", ") || "(unknown)"}, ` +
      `but language metadata is incomplete:\n${issues.join("\n")}`,
  );
}

/**
 * `## 评定框架` -> { id: "评定框架", title: "评定框架", children: [...] } — matches rehype-slug.
 * H3 headings become children of the preceding H2; headings inside <Tabs> are skipped
 * (the same statement is rendered in every language tab) but still consume slugs.
 */
export function extractChapters(body: string): Chapter[] {
  const slugger = new GithubSlugger();
  const chapters: Chapter[] = [];
  let inFence = false;
  let tabsDepth = 0;

  for (const line of body.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    if (/<Tabs\b/.test(line)) tabsDepth += 1;
    if (/<\/Tabs>/.test(line)) tabsDepth = Math.max(0, tabsDepth - 1);

    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (!match) continue;

    const title = stripMarkdown(match[2])
      .replace(/\{#[^}]*\}\s*$/, "")
      .trim();
    if (!title) continue;
    const id = slugger.slug(title);
    if (tabsDepth > 0) continue;

    const level = match[1].length;
    if (level === 2) {
      chapters.push({ id, title });
    } else if (level === 3) {
      const parent = chapters[chapters.length - 1];
      if (!parent) continue;
      (parent.children ??= []).push({ id, title });
    }
  }

  return chapters;
}
