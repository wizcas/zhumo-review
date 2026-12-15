import { readFileSync } from "node:fs";
import { compile } from "@mdx-js/mdx";
import matter from "gray-matter";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { parseFrontmatter } from "./schema.js";
import { validateQuestionLanguages } from "./server/questions.js";

const html = readFileSync(
  new URL("../templates/scorecard.html.hbs", import.meta.url),
  "utf8",
);
const markdown = readFileSync(
  new URL("../templates/scorecard.md.hbs", import.meta.url),
  "utf8",
);

describe("html export template", () => {
  it("preconnects to every font host", () => {
    expect(html).toContain(
      'rel="preconnect" href="https://fonts.googleapis.com"',
    );
    expect(html).toContain('rel="preconnect" href="https://fonts.gstatic.com"');
    expect(html).toContain(
      'rel="preconnect" href="https://fontsapi.zeoseven.com"',
    );
  });

  it("loads Castoro, Cascadia Code and Inter from Google Fonts", () => {
    expect(html).toContain("family=Castoro");
    expect(html).toContain("family=Cascadia+Code");
    expect(html).toContain("family=Inter");
  });

  it("loads the Chinese faces from zeoseven", () => {
    expect(html).toContain("zeoseven.com/2246/main/result.css");
    expect(html).toContain("zeoseven.com/159/main/result.css");
  });

  it("uses the full font stacks", () => {
    expect(html).toContain("寒蝉锦书宋Pro");
    expect(html).toContain("Sarasa Mono SC");
  });
});

describe("markdown export template", () => {
  it("renders the score table and the notes", () => {
    expect(markdown).toContain("{{#each rows}}");
    expect(markdown).toContain("{{record.notes.pros}}");
    expect(markdown).toContain("{{band}}");
    expect(markdown).not.toContain("### 📌");
  });

  it("renders observation and manual sections when present", () => {
    expect(markdown).toContain("observationGroups");
    expect(markdown).toContain("manualFields");
    expect(html).toContain("observationGroups");
    expect(html).toContain("manualFields");
  });
});

describe("question scaffold templates", () => {
  const question = readFileSync(
    new URL("../templates/question/question.mdx.hbs", import.meta.url),
    "utf8",
  );
  const scorecard = readFileSync(
    new URL("../templates/question/scorecard.json.hbs", import.meta.url),
    "utf8",
  );

  it("includes bilingual question cards, copyable env prep and testing download", () => {
    expect(question).toContain("<QuestionCard label=");
    expect(question).toContain("<CopyBlock");
    expect(question).toContain("<Tabs>");
    expect(question).toContain('<Tab label="中文" lang="zh">');
    expect(question).toContain('<Tab label="English" lang="en">');
    expect(question).toContain(
      "Write the English version of the task statement here",
    );
    expect(question).toContain("<TestingDownload");
    expect(question).toContain("<Rubric />");
    expect(question).toMatch(/^role: 未分类$/m);
  });

  it("ships localized title and subtitle frontmatter for every statement language", () => {
    const parsed = matter(question.replaceAll("{{id}}", "sample-question"));
    const frontmatter = parseFrontmatter(parsed.data);
    expect(frontmatter.titleI18n).toEqual({
      zh: "sample-question",
      en: "sample-question",
    });
    expect(frontmatter.subtitleI18n?.zh).toBeTruthy();
    expect(frontmatter.subtitleI18n?.en).toBeTruthy();
    expect(() =>
      validateQuestionLanguages(frontmatter, parsed.content),
    ).not.toThrow();
  });

  it("uses one QuestionCard and one CopyBlock with Tabs instead of stacking languages", () => {
    expect(question.match(/<QuestionCard\b/g)?.length).toBe(1);
    expect(question.match(/<CopyBlock\b/g)?.length).toBe(1);
    expect(question.match(/<Tabs>/g)?.length).toBe(2);
    expect(question.match(/<Tab label=/g)?.length).toBe(4);
  });

  it("compiles the question template with MDX", async () => {
    const body = matter(
      question.replaceAll("{{id}}", "sample-question"),
    ).content;
    const compiled = await compile(body, {
      outputFormat: "function-body",
      remarkPlugins: [remarkGfm],
    });
    expect(String(compiled)).toContain("Tabs");
    expect(String(compiled)).toContain("Tab");
  });

  it("includes score items, observations and recordFields", () => {
    const parsed = JSON.parse(scorecard);
    expect(parsed.observations.length).toBeGreaterThan(0);
    expect(parsed.recordFields.length).toBeGreaterThan(0);
    expect(parsed.recordFields[0].type).toBe("textarea");
  });
});
