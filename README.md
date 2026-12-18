# Zhumo Review 朱墨本

A local-first interview question bank and scorecard. Your questions and score
records live in your own repository as plain files; Zhumo Review is only the
viewer and the scoring tool.

> 题库和评分记录都是你自己的私有数据（`questions/`、`records/`），
> 跟着 git 走；平台本身是一个 npm 包。

## Why

Interview material rots in three ways: it lives in someone's notes, the rubric
drifts between interviewers, and the scorecards end up in a spreadsheet nobody
revisits. Zhumo Review keeps all three in one place, as files you can review and
diff.

- **Question bank as files** — each question is an MDX file plus a
  `scorecard.json`; both are edited in your editor, reviewed in a PR.
- **Scoring during the interview** — a scorecard dock with a timer, per-item
  weights, per-item evidence, and Pro / Con / Question notes.
- **Records as JSON** — one file per interview, named after the date, the time
  and the candidate. Renaming a field renames the file.
- **Exports** — JSON, Markdown and a standalone HTML report, rendered from
  templates you can override.

## Requirements

- Node.js >= 20.19
- pnpm (or npm)

## Quick start

```bash
npm create zhumo-review@latest my-interviews
cd my-interviews
pnpm install
pnpm dev        # http://localhost:5901
```

Or add it to an existing data repository:

```bash
pnpm add -D zhumo-review
npx zhumo init         # writes questions/, records/, kit.config.ts
npx zhumo dev
```

The npm package is `zhumo-review`; the command it installs is `zhumo`.

`zhumo dev` starts a local server at http://localhost:5901 and reads the
question bank from the current working directory. Nothing is uploaded. The
packaged build will serve on port `5900`; both can be overridden with
`--port` or `kit.config.ts` (`devPort` / `port`).

## Data layout

```
my-interviews/
├─ kit.config.ts            # title, port, optional tag colours
├─ questions/
│  └─ async-scheduler/
│     ├─ question.mdx       # frontmatter + MDX body
│     ├─ scorecard.json     # groups, items, weights, bands, observations, recordFields
│     └─ testing/           # optional: files offered as a one-click zip download
└─ records/
   ├─ 2026-11-14.1430.张三.json
   └─ _trash/
```

### `question.mdx`

```mdx
---
title: 异步任务调度器
subtitle: 并发控制与 Promise 队列
titleI18n:
  zh: 异步任务调度器
  en: Async Task Scheduler
subtitleI18n:
  zh: 并发控制与 Promise 队列
  en: Concurrency Control and Promise Queues
role: 后端工程师
level: L3
levelLabel: 中级
duration: 30 min
stack: JavaScript · TypeScript 5
format: 现场 / 在线笔试
tags: [javascript, typescript, promise]
summary: 30 分钟实现一个并发上限为 2 的异步调度器。
---

## 评定框架

正文用 Markdown；需要版式时用内置组件：

<Callout tone="info">
  **核心判据**：他是否理解「同时运行的任务数量」和「每批任务数量」的区别。
</Callout>

<Duo>
  <Panel tone="good" title="绿旗">…</Panel>
  <Panel tone="good" title="红旗">…</Panel>
</Duo>

<Timeline>
  <Step time="00:00 – 04:00" title="澄清与建模">…</Step>
</Timeline>
```

`role` is optional and free-form; each question belongs to at most one role.
Questions without a role are grouped under 「未分类」. The home page lists
questions by role first and shows recent scoring records below as secondary
content.

### `scorecard.json`
```json
{
  "version": 1,
  "max": 100,
  "groups": [
    {
      "id": "core",
      "title": "核心实现",
      "items": [
        { "id": "window", "label": "并发窗口", "max": 30, "fullCredit": "…" }
      ]
    }
  ],
  "bands": [
    { "min": 90, "max": 100, "label": "Strong Senior", "tone": "accent" },
    { "min": 0, "max": 49, "label": "No Hire", "tone": "red" }
  ],
  "observations": [
    {
      "id": "process",
      "title": "现场观察",
      "items": [
        { "id": "restate", "label": "先复述理解与思路" },
        { "id": "blind-ai", "label": "全盘接受 AI 结果", "negative": true }
      ]
    }
  ],
  "recordFields": [
    {
      "id": "prompt-quote",
      "label": "候选人提示词摘录",
      "type": "textarea",
      "placeholder": "记录关键提示词"
    }
  ]
}
```

`bands` must cover `0..max` without gaps. `zhumo dev` refuses to start when
the scorecard is inconsistent, and prints the reason.

Optional `observations` render checkbox groups in the dock ("现场记录"). An
observation item can set `"input": true` (with optional
`"inputPlaceholder"`) to render an inline text input; the value is stored in
`manual[item.id]` and included in exports. Optional `recordFields` render
free-text inputs ("手动记录"). Both are saved with the record and included in
exports. Score items, observation items and record field ids share one
namespace and must be unique.

### `testing/`

Put files for the candidate under `questions/<id>/testing/`. The question page
shows a download button that packages the whole directory as a zip via the local
server (`zhumo dev` / `zhumo serve`). Do not put answers or hidden probes
there.

### `kit.config.ts`

```ts
export default {
  title: "朱墨本",
  repoUrl: "https://github.com/acme/my-interviews", // 顶栏项目仓库链接
  port: 5900,      // release build (`zhumo serve`)
  devPort: 5901,   // dev server (`zhumo dev`)
  tags: {
    react: { label: "React", color: "accent" },
    "live-coding": { label: "Live coding" },
  },
};
```

`repoUrl` adds a project repository link to the top bar. It must be a valid
`http(s)` URL; when omitted or empty, the link is not rendered. A GitHub URL
shows the GitHub icon with the `owner/repo` name in its tooltip, other URLs use
a generic link icon. The page footer shows the project copyright and a link
attributed to the Zhumo Review engine.

`label` replaces the raw tag text in the UI; `color` is one of
`accent | amber | gray | red` and defaults to `gray`.

## Records

A record is identified by its file name without the extension:

```
records/2026-11-14.1430.张三.json   →   2026-11-14.1430.张三
```

Changing the date, the time or the candidate renames the file automatically.
Deleting a record moves it to `records/_trash/`.

## Built-in MDX components

| Component | Purpose |
|---|---|
| `<Callout tone="info\|warn\|bad\|good">` | Tinted note block |
| `<Duo>` + `<Panel tone title>` | Two-column comparison |
| `<Timeline>` + `<Step time title>` | Chronological observation notes |
| `<Checklist>` | Unchecked verification list |
| `<Q label="Q4" question="…">` | Collapsible follow-up question |
| `<Tabs>` + `<Tab label="中文" lang="zh">` / `<Tab label="English" lang="en">` | Accessible tab switcher (ARIA tablist/tabpanel, arrow keys, wraps on narrow screens); all language tabs stay in sync; remembers the selected label in localStorage |
| `<QuestionCard label="题目原文">` | Question statement with rich-text, Markdown, image copy and standalone HTML download actions; place `<Tabs>` inside for bilingual content, actions only include the active language |
| `<CopyBlock title="…" copyLabel="复制发给候选人">` | Copyable block for environment prep / messages to the candidate; place `<Tabs>` inside for bilingual content, copy only includes the active tab |
| `<TestingDownload label="下载测试数据包" />` | One-click zip download when `questions/<id>/testing/` has files |
| `<Rubric />` | Renders the scorecard weights as a table |

### Bilingual content with `<Tabs>`

Put both languages in one `<QuestionCard>` or `<CopyBlock>` and switch them with
`<Tabs>`; the first tab is active by default. Copy actions (rich text, Markdown,
image, and `<CopyBlock>` plain text) and the standalone HTML download only read
the active tab.

A multilingual question statement also requires localized titles and subtitles in
frontmatter. Use standard i18n language codes (`zh`, `en`, `zh-CN`, …) as keys, and
put the same code in each `<Tab>`'s `lang` attribute while keeping `label` as the
natural display text (`中文`, `English`, …):

```yaml
titleI18n:
  zh: 异步任务调度器
  en: Async Task Scheduler
subtitleI18n:
  zh: 并发控制与 Promise 队列
  en: Concurrency Control and Promise Queues
```

`zhumo check` and `zhumo dev` reject a multilingual `<QuestionCard>` whose
`<Tab>` elements lack a `lang` code or whose languages are missing from
`titleI18n` / `subtitleI18n`. The downloaded HTML and the page hero use the
currently selected language. Single-language questions keep working with just
`title` / `subtitle`.

```mdx
<CopyBlock title="环境准备" copyLabel="复制发给候选人">
  <Tabs>
    <Tab label="中文" lang="zh">面试前请准备好……</Tab>
    <Tab label="English" lang="en">Please prepare before the interview…</Tab>
  </Tabs>
</CopyBlock>

<QuestionCard label="题目原文">
  <Tabs>
    <Tab label="中文" lang="zh">在这里写中文题目正文……</Tab>
    <Tab label="English" lang="en">Write the English statement here…</Tab>
  </Tabs>
</QuestionCard>
```

All language `<Tabs>` on the page switch together: tabs with the same label set
(e.g. `中文` / `English`) share the selection automatically and the chosen label
is remembered in `localStorage` (keyed by the tab label set, e.g.
`zhumo-review:tabs:English%7C%E4%B8%AD%E6%96%87`) so a language choice survives
reloads across questions. Use `persist={false}` or `storageKey="…"` to opt out
or customize storage; give different label sets the same `sync="lang"` prop to
link them explicitly. Single-language `<QuestionCard>` and `<CopyBlock>` usage
without `<Tabs>` continues to work unchanged.

### A CJK emphasis gotcha

Markdown's emphasis rules are unfriendly to Chinese. A closing `**` that sits
between a punctuation mark and a CJK character is not recognised:

```md
<!-- renders the asterisks literally -->
**核心判据：**他是否…
```

Move the punctuation outside the emphasis instead:

```md
**核心判据**：他是否…
```

## CLI

| Command | What it does |
|---|---|
| `zhumo init` | Scaffold `questions/`, `records/` and `kit.config.ts` |
| `zhumo dev` | Start the local server on 5901 (`--port`, `--open`) |
| `zhumo build` | Build a static copy into `dist/` |
| `zhumo serve` | Serve `dist/` plus the records API on 5900 |
| `zhumo new-question <id>` | Create a question folder from the template |
| `zhumo check [id]` | Validate frontmatter, scorecard.json and MDX compilation |

### Question template and agent skill

`zhumo new-question <id>` scaffolds a bilingual question (one
`<QuestionCard>` with `<Tabs>` switching Chinese and English), a copyable
environment-preparation block (one `<CopyBlock>` with `<Tabs>`), a testing-data
download entry (`<TestingDownload />`), and a `scorecard.json` with scoring
items, `observations` and `recordFields`.

The bundled agent skill at `.agents/skills/zhumo-question/SKILL.md` (also
copied into new data projects created with `npm create zhumo-review`) turns a
description or an HTML/Markdown report into a validated question in one step.

`build` produces the static bundle; `serve` is what makes the records writable,
because writing JSON needs a Node process. The dev server (5901) and the
release server (5900) share the same API middleware.

## Development

```bash
pnpm install
pnpm dev            # runs examples/demo against the workspace package
pnpm typecheck
pnpm test
```

The demo under `examples/demo` is a consumer project: it depends on
`zhumo-review` through the workspace protocol, exactly as a real user would.

Releases are managed by Release Please through a reviewed release PR, which
updates versions and `CHANGELOG.md` and publishes both npm packages on merge. See
[CONTRIBUTING.md](./CONTRIBUTING.md#releases) for the release flow and one-time
repository setup.

## Status

Early. The schema is stable enough to use, but expect changes before `1.0`.

## License

MIT. The Inkstone-inspired palette and typographic rules are adapted from the
author's own theme system; see `NOTICE.md`.
