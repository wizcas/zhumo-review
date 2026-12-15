#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@mdx-js/mdx";
import matter from "gray-matter";
import Handlebars from "handlebars";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { createServer, build as viteBuild, preview as vitePreview } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { loadConfig } from "./server/config.js";
import {
  loadAllQuestions,
  loadQuestion,
  listQuestionIds,
} from "./server/questions.js";
import { zhumoben } from "./plugin.js";

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));
const appRoot = path.join(pkgRoot, "app");
const templatesRoot = fileURLToPath(new URL("../templates", import.meta.url));

/** Port of the packaged/release build. */
export const RELEASE_PORT = 5900;
/** Port used by the dev server. */
export const DEV_PORT = 5901;

const HELP = `
zhumoben — local-first interview question bank and scorecard

Usage:
  zhumoben dev [--port 5901] [--open]
  zhumoben build
  zhumoben serve [--port 5900]
  zhumoben init
  zhumoben new-question <id>
  zhumoben check [id]

The current directory is your data project: questions/, records/ and
kit.config.ts. Nothing leaves this machine.
`.trim();

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const command = argv[0] ?? "dev";

  if (command === "-h" || command === "--help" || command === "help") {
    console.log(HELP);
    return;
  }

  if (command === "-v" || command === "--version") {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(pkgRoot, "package.json"), "utf8"),
    ) as { version: string };
    console.log(pkg.version);
    return;
  }

  if (command === "init") {
    await init(process.cwd());
    return;
  }

  if (command === "new-question") {
    const id = argv[1];
    if (!id) {
      console.error("usage: zhumoben new-question <id>");
      process.exitCode = 1;
      return;
    }
    await newQuestion(process.cwd(), id);
    return;
  }

  if (command === "check") {
    await check(process.cwd(), argv[1]);
    return;
  }

  if (command === "dev") {
    await dev(process.cwd(), argv.slice(1));
    return;
  }

  if (command === "build") {
    await buildStatic(process.cwd());
    return;
  }

  if (command === "serve") {
    await serve(process.cwd(), argv.slice(1));
    return;
  }

  console.error(`unknown command "${command}"\n\n${HELP}`);
  process.exitCode = 1;
}

async function dev(cwd: string, args: string[]): Promise<void> {
  if (!fs.existsSync(appRoot)) {
    throw new Error(
      `app assets are missing at ${appRoot}; the package is broken`,
    );
  }

  const config = await loadConfig(cwd);

  const ids = await listQuestionIds(cwd);
  if (ids.length === 0) {
    console.warn(
      `\n[zhumoben] no questions found in ${path.join(cwd, "questions")}\n` +
        `           run "zhumoben init" or "zhumoben new-question <id>" first.\n`,
    );
  }

  // Fail fast with a readable message instead of a Vite overlay.
  await assertQuestions(cwd);

  const portFlag = args.indexOf("--port");
  const port =
    portFlag >= 0 ? Number(args[portFlag + 1]) : (config.devPort ?? DEV_PORT);
  const open = args.includes("--open") || config.open === true;

  const server = await createServer({
    root: appRoot,
    configFile: false,
    envDir: false,
    cacheDir: path.join(cwd, "node_modules", ".zhumoben"),
    plugins: [react(), tailwindcss(), zhumoben({ cwd, config })],
    server: {
      port,
      open,
      fs: { allow: [appRoot, cwd] },
    },
  });

  await server.listen();
  server.printUrls();
  console.log(
    `\n  zhumoben · ${config.title ?? "Interview Kit"}\n` +
      `  dev     http://localhost:${port}\n` +
      `  release :${config.port ?? RELEASE_PORT}\n` +
      `  data    ${cwd}\n` +
      `  questions ${ids.length}\n`,
  );
}

async function assertQuestions(cwd: string): Promise<void> {
  try {
    await loadAllQuestions(cwd);
  } catch (error) {
    console.error(`\n[zhumoben] ${(error as Error).message}\n`);
    process.exit(1);
  }
}

async function buildStatic(cwd: string): Promise<void> {
  const config = await loadConfig(cwd);
  await assertQuestions(cwd);

  const outDir = path.join(cwd, "dist");
  await viteBuild({
    root: appRoot,
    configFile: false,
    envDir: false,
    base: "./",
    plugins: [react(), tailwindcss(), zhumoben({ cwd, config })],
    build: { outDir, emptyOutDir: true },
  });

  console.log(
    `\n  built ${outDir}\n` +
      `  next: zhumoben serve   (http://localhost:${config.port ?? RELEASE_PORT})\n`,
  );
}

async function serve(cwd: string, args: string[]): Promise<void> {
  const config = await loadConfig(cwd);
  const outDir = path.join(cwd, "dist");

  if (!fs.existsSync(path.join(outDir, "index.html"))) {
    throw new Error("dist/index.html not found — run `zhumoben build` first");
  }

  await assertQuestions(cwd);

  const portFlag = args.indexOf("--port");
  const port =
    portFlag >= 0 ? Number(args[portFlag + 1]) : (config.port ?? RELEASE_PORT);

  const server = await vitePreview({
    root: appRoot,
    configFile: false,
    envDir: false,
    plugins: [react(), tailwindcss(), zhumoben({ cwd, config })],
    build: { outDir },
    preview: { port, open: config.open === true },
  });

  server.printUrls();
  console.log(
    `\n  zhumoben serve · ${config.title ?? "Interview Kit"}\n` +
      `  url     http://localhost:${port}\n` +
      `  data    ${cwd}\n`,
  );
}

async function init(cwd: string): Promise<void> {
  const questions = path.join(cwd, "questions");
  const records = path.join(cwd, "records");
  fs.mkdirSync(questions, { recursive: true });
  fs.mkdirSync(records, { recursive: true });

  const configFile = path.join(cwd, "kit.config.ts");
  if (!fs.existsSync(configFile)) {
    fs.writeFileSync(
      configFile,
      `export default {
  title: "Interview Kit",
  port: 5900,
  devPort: 5901,
  // tags: { react: { color: "accent" } },
};\n`,
      "utf8",
    );
  }

  const readme = path.join(questions, "README.md");
  if (!fs.existsSync(readme)) {
    fs.writeFileSync(
      readme,
      `# 题库

每个子目录是一道题：

- \`question.mdx\` — frontmatter（标题、难度、标签…）+ 正文
- \`scorecard.json\` — 评分维度、分值、档位，以及可选的现场记录（observations）和手动记录字段（recordFields）
- \`testing/\` — 可选；放测试数据文件，题目页会出现「下载测试数据包」按钮

新建：\`npx zhumoben new-question <id>\`
校验：\`npx zhumoben check [id]\`

新题目会自带中英文 \`<QuestionCard>\`（内部用 \`<Tabs>\` / \`<Tab>\` 切换）、可复制的环境准备 \`<CopyBlock>\`（同样用 \`<Tabs>\` 切换）和测试数据下载入口 \`<TestingDownload />\`。
可用 agent skill：\`.agents/skills/zhumoben-question/SKILL.md\`。
`,
      "utf8",
    );
  }

  const gitkeep = path.join(records, ".gitkeep");
  if (!fs.existsSync(gitkeep)) fs.writeFileSync(gitkeep, "", "utf8");

  console.log(
    `\n  zhumoben initialised in ${cwd}\n` + `  next: npx zhumoben dev\n`,
  );
}

function renderQuestionTemplate(file: string, id: string): string {
  const source = fs.readFileSync(
    path.join(templatesRoot, "question", file),
    "utf8",
  );
  return Handlebars.compile(source, { noEscape: true })({ id });
}

async function newQuestion(cwd: string, id: string): Promise<void> {
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    throw new Error(
      "question id may only contain letters, digits, dot, dash and underscore",
    );
  }
  const dir = path.join(cwd, "questions", id);
  if (fs.existsSync(dir)) {
    throw new Error(`question "${id}" already exists`);
  }
  fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(
    path.join(dir, "question.mdx"),
    renderQuestionTemplate("question.mdx.hbs", id),
    "utf8",
  );

  fs.writeFileSync(
    path.join(dir, "scorecard.json"),
    renderQuestionTemplate("scorecard.json.hbs", id).trimEnd() + "\n",
    "utf8",
  );

  console.log(
    `  created questions/${id}\n` +
      `  next: edit question.mdx and scorecard.json, add testing/ files if needed,\n` +
      `        then run "zhumoben check ${id}"\n`,
  );
}

async function check(cwd: string, onlyId?: string): Promise<void> {
  const ids = onlyId ? [onlyId] : await listQuestionIds(cwd);
  if (ids.length === 0) {
    console.log("  no questions to check\n");
    return;
  }

  let failed = 0;
  for (const id of ids) {
    try {
      const question = await loadQuestion(cwd, id);
      const raw = await fs.promises.readFile(question.file, "utf8");
      const parsed = matter(raw);
      await compile(parsed.content, {
        outputFormat: "program",
        providerImportSource: "@mdx-js/react",
        remarkPlugins: [remarkGfm],
        rehypePlugins: [rehypeSlug],
        development: false,
      });
      const testing = question.testing
        ? ` · testing/${question.testing.fileCount} files`
        : "";
      console.log(`  ok    questions/${id}${testing}`);
    } catch (error) {
      failed += 1;
      console.error(
        `  fail  questions/${id}\n        ${(error as Error).message}`,
      );
    }
  }

  if (failed > 0) {
    process.exitCode = 1;
    console.error(`\n${failed} question(s) failed validation\n`);
  } else {
    console.log(`\n${ids.length} question(s) ok\n`);
  }
}

main().catch((error) => {
  console.error(`\n[zhumoben] ${(error as Error).message}\n`);
  process.exit(1);
});
