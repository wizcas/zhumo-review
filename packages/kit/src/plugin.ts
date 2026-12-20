import fs from "node:fs";
import path from "node:path";
import { compile } from "@mdx-js/mdx";
import matter from "gray-matter";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import type { Plugin, ViteDevServer } from "vite";
import {
  listQuestionIds,
  loadAllQuestions,
  loadModule,
  loadQuestion,
  modulesDir,
  toMeta,
} from "./server/questions.js";
import { createApiMiddleware } from "./server/middleware.js";
import type { KitConfig } from "../shared/types.js";

const VIRTUAL_PREFIX = "\0zhumo:";

export interface ZhumoReviewPluginOptions {
  cwd: string;
  config?: KitConfig;
}

export function zhumoReview(options: ZhumoReviewPluginOptions): Plugin {
  const { cwd } = options;
  const config = options.config ?? {};
  const questionsRoot = path.join(cwd, "questions");
  const modulesRoot = modulesDir(cwd);
  const watchRoots = [questionsRoot, modulesRoot];

  return {
    name: "zhumo-review",

    resolveId(id) {
      if (id === "virtual:zhumo/questions") {
        return `${VIRTUAL_PREFIX}questions`;
      }
      if (id === "virtual:zhumo/config") {
        return `${VIRTUAL_PREFIX}config`;
      }
      if (id.startsWith("virtual:zhumo/question/")) {
        return VIRTUAL_PREFIX + id.slice("virtual:zhumo/".length);
      }
      if (id.startsWith("virtual:zhumo/module/")) {
        return VIRTUAL_PREFIX + id.slice("virtual:zhumo/".length);
      }
      return null;
    },

    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) return null;
      const key = id.slice(VIRTUAL_PREFIX.length);

      if (key === "config") {
        return `export const config = ${JSON.stringify(config)};\n`;
      }

      if (key === "questions") {
        return renderQuestionIndex(cwd);
      }

      if (key.startsWith("question/")) {
        return renderQuestionModule(cwd, key.slice("question/".length));
      }

      if (key.startsWith("module/")) {
        return renderModuleModule(cwd, key.slice("module/".length));
      }

      return null;
    },

    configurePreviewServer(server) {
      server.middlewares.use(createApiMiddleware({ cwd, config }));
    },

    configureServer(server: ViteDevServer) {
      server.middlewares.use(createApiMiddleware({ cwd, config }));

      const roots = watchRoots.filter((root) => fs.existsSync(root));
      if (roots.length > 0) {
        server.watcher.add(roots);
        server.watcher.on("all", (_event, file) => {
          if (!roots.some((root) => file.startsWith(root))) return;
          const modules = server.moduleGraph.idToModuleMap;
          for (const [moduleId, mod] of modules) {
            if (moduleId.startsWith(VIRTUAL_PREFIX)) {
              server.moduleGraph.invalidateModule(mod);
            }
          }
          server.ws.send({ type: "full-reload" });
        });
      }
    },
  };
}

async function renderQuestionIndex(cwd: string): Promise<string> {
  const questions = await loadAllQuestions(cwd);
  const entries = questions.map((question) => {
    const meta = toMeta(question);
    const moduleEntries = question.modules.map((module) => {
      const moduleMeta = {
        id: module.id,
        title: module.manifest.title,
        kind: module.manifest.kind,
        ...(module.manifest.collapsed !== undefined
          ? { collapsed: module.manifest.collapsed }
          : {}),
        chapters: module.chapters,
      };
      return `{
    meta: ${JSON.stringify(moduleMeta)},
    load: () => import("virtual:zhumo/module/${module.id}")
  }`;
    });
    return `{
  meta: ${JSON.stringify(meta)},
  load: () => import("virtual:zhumo/question/${question.id}"),
  modules: [${moduleEntries.join(",\n")}]
}`;
  });

  return `export const questions = [\n${entries.join(",\n")}\n];\n`;
}

async function compileMdx(content: string): Promise<string> {
  const compiled = await compile(content, {
    outputFormat: "program",
    providerImportSource: "@mdx-js/react",
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeSlug],
    development: false,
  });
  return String(compiled);
}

async function renderQuestionModule(cwd: string, id: string): Promise<string> {
  const question = await loadQuestion(cwd, id);
  const parsed = matter(await fs.promises.readFile(question.file, "utf8"));
  const compiled = await compileMdx(parsed.content);
  return `${compiled}\nexport const frontmatter = ${JSON.stringify(parsed.data)};\n`;
}

async function renderModuleModule(cwd: string, id: string): Promise<string> {
  const module = await loadModule(cwd, id);
  const parsed = matter(await fs.promises.readFile(module.file, "utf8"));
  const compiled = await compileMdx(parsed.content);
  return `${compiled}\nexport const frontmatter = ${JSON.stringify(parsed.data)};\n`;
}

export async function warmup(cwd: string): Promise<void> {
  const ids = await listQuestionIds(cwd);
  if (ids.length === 0) return;
  await loadAllQuestions(cwd);
}
