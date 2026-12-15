import { describe, expect, it } from "vitest";
import type { QuestionFrontmatter, QuestionMeta } from "../shared/types.js";
import { parseFrontmatter } from "./schema.js";
import {
  questionStatementLanguages,
  validateQuestionLanguages,
} from "./server/questions.js";
import {
  buildQuestionHtml,
  localizedQuestionText,
  questionLanguages,
} from "../app/src/lib/question-html";

const bilingualQuestion = `<QuestionCard label="题目原文">
<Tabs>
<Tab label="中文" lang="zh">中文题面</Tab>
<Tab label="English" lang="en">English statement</Tab>
</Tabs>
</QuestionCard>`;

describe("question title/subtitle localization validation", () => {
  it("collects only language codes inside QuestionCard tabs", () => {
    const body = `
<CopyBlock>
<Tabs><Tab label="日本語" lang="ja">準備</Tab></Tabs>
</CopyBlock>
${bilingualQuestion}`;
    expect(questionStatementLanguages(body)).toEqual(["zh", "en"]);
  });

  it("allows single-language questions without translation maps", () => {
    const frontmatter = parseFrontmatter({
      title: "单语题",
    }) as QuestionFrontmatter;
    expect(() =>
      validateQuestionLanguages(
        frontmatter,
        `<QuestionCard label="题目原文"><Tabs><Tab label="中文" lang="zh">题面</Tab></Tabs></QuestionCard>`,
      ),
    ).not.toThrow();
    expect(() =>
      validateQuestionLanguages(
        frontmatter,
        `<QuestionCard label="题目原文">题面</QuestionCard>`,
      ),
    ).not.toThrow();
  });

  it("requires title and subtitle translations for every language code in the card", () => {
    const frontmatter = parseFrontmatter({
      title: "异步竞态",
      subtitle: "请求生命周期",
      titleI18n: { zh: "异步竞态" },
      subtitleI18n: { zh: "请求生命周期" },
    }) as QuestionFrontmatter;

    expect(() =>
      validateQuestionLanguages(frontmatter, bilingualQuestion),
    ).toThrow(/missing titleI18n\["en"\][\s\S]*missing subtitleI18n\["en"\]/);
  });

  it("requires Tab lang attributes for multilingual statements", () => {
    const frontmatter = parseFrontmatter({
      title: "异步竞态",
      subtitle: "请求生命周期",
      titleI18n: { zh: "异步竞态", en: "Async Race" },
      subtitleI18n: { zh: "请求生命周期", en: "Request Lifecycle" },
    }) as QuestionFrontmatter;
    const body = `<QuestionCard label="题目原文"><Tabs>
      <Tab label="中文">中文题面</Tab>
      <Tab label="English">English statement</Tab>
    </Tabs></QuestionCard>`;
    expect(() => validateQuestionLanguages(frontmatter, body)).toThrow(
      /<Tab label="中文"> is missing lang="…"[\s\S]*<Tab label="English"> is missing lang="…"/,
    );
  });

  it("accepts complete localized data keyed by standard language codes", () => {
    const frontmatter = parseFrontmatter({
      title: "异步竞态",
      subtitle: "请求生命周期",
      titleI18n: { zh: "异步竞态", en: "Async Race" },
      subtitleI18n: { zh: "请求生命周期", en: "Request Lifecycle" },
    }) as QuestionFrontmatter;
    expect(() =>
      validateQuestionLanguages(frontmatter, bilingualQuestion),
    ).not.toThrow();
  });

  it("matches translation map keys case-insensitively", () => {
    const frontmatter = parseFrontmatter({
      title: "异步竞态",
      subtitle: "请求生命周期",
      titleI18n: { ZH: "异步竞态", EN: "Async Race" },
      subtitleI18n: { ZH: "请求生命周期", EN: "Request Lifecycle" },
    }) as QuestionFrontmatter;
    expect(() =>
      validateQuestionLanguages(frontmatter, bilingualQuestion),
    ).not.toThrow();
  });

  it("rejects empty translations and non-standard language keys", () => {
    expect(() =>
      parseFrontmatter({
        title: "题",
        titleI18n: { zh: "题", en: "   " },
      }),
    ).toThrow(/invalid question frontmatter/);
    expect(() =>
      parseFrontmatter({
        title: "题",
        titleI18n: { 中文: "题", en: "Title" },
      }),
    ).toThrow(/standard i18n code/);
    expect(() =>
      parseFrontmatter({
        title: "题",
        subtitleI18n: { "": "副标题" },
      }),
    ).toThrow(/invalid question frontmatter/);
  });
});

describe("standalone question HTML", () => {
  const meta = {
    id: "async-race",
    title: "异步竞态与取消",
    subtitle: "请求生命周期与错误处理",
    titleI18n: { zh: "异步竞态与取消", en: "Async Race Conditions" },
    subtitleI18n: { zh: "请求生命周期与错误处理", en: "Request Lifecycle" },
    tags: [],
    chapters: [],
    scorecard: { version: 1, max: 1, groups: [], bands: [] },
  } as QuestionMeta;

  it("lists localized languages and resolves by language code with fallback", () => {
    expect(questionLanguages(meta)).toEqual(["zh", "en"]);
    expect(localizedQuestionText(meta, "title", "en")).toBe(
      "Async Race Conditions",
    );
    expect(localizedQuestionText(meta, "subtitle", "en")).toBe(
      "Request Lifecycle",
    );
    expect(localizedQuestionText(meta, "title", "EN")).toBe(
      "Async Race Conditions",
    );
    expect(localizedQuestionText(meta, "title", "de")).toBe("异步竞态与取消");
    expect(localizedQuestionText(meta, "title", null)).toBe("异步竞态与取消");
  });

  it("builds a standalone document with localized title, subtitle and body only", () => {
    const html = buildQuestionHtml({
      meta,
      language: "en",
      bodyHtml: "<p>Implement <code>search()</code>.</p>",
      styles: ".qcard{color:#333}",
      fontLinks: "",
    });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<title>Async Race Conditions</title>");
    expect(html).toContain("<h1>Async Race Conditions</h1>");
    expect(html).toContain('<p class="hero__sub">Request Lifecycle</p>');
    expect(html).toContain("<p>Implement <code>search()</code>.</p>");
    expect(html).toContain(".qcard{color:#333}");
    expect(html).not.toContain("异步竞态与取消");
    expect(html).not.toContain("<script");
  });

  it("escapes localized text in the document title and heading", () => {
    const html = buildQuestionHtml({
      meta: { ...meta, title: "A <B> & C", titleI18n: { zh: "A <B> & C" } },
      language: "zh",
      bodyHtml: "<p>body</p>",
      styles: "",
      fontLinks: "",
    });
    expect(html).toContain("<title>A &lt;B&gt; &amp; C</title>");
    expect(html).toContain("<h1>A &lt;B&gt; &amp; C</h1>");
  });
});
