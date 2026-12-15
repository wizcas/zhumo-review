# zhumoben

Local-first interview question bank and scorecard. Questions and score records
are files in your own repository; `zhumoben` is the viewer and the scoring tool.

```bash
npm create zhumoben@latest my-interviews
cd my-interviews
pnpm install
pnpm dev        # http://localhost:5901
```

Or add it to an existing data project:

```bash
pnpm add -D zhumoben
npx zhumoben init
npx zhumoben dev
```

## Commands

| Command | What it does |
|---|---|
| `zhumoben dev` | Local server on 5901, reads `questions/` from the cwd |
| `zhumoben build` | Static build into `dist/` |
| `zhumoben serve` | Serve `dist/` with the records API on 5900 |
| `zhumoben init` | Scaffold `questions/`, `records/`, `kit.config.ts` |
| `zhumoben new-question <id>` | Create a question folder from the template |
| `zhumoben check [id]` | Validate frontmatter, scorecard.json and MDX compilation |

## Data layout

```
questions/<id>/question.mdx     frontmatter + MDX body
questions/<id>/scorecard.json   groups, items, weights, bands, observations, recordFields
questions/<id>/testing/         optional files for the one-click zip download
records/<date>.<time>.<name>.json
```

New questions come with a bilingual `<QuestionCard>` and a copyable `<CopyBlock>`
for environment preparation, each switching Chinese and English with `<Tabs>`,
plus a `<TestingDownload />` entry. The bundled
`.agents/skills/zhumoben-question/SKILL.md` skill generates complete questions
from a description or an existing HTML/Markdown report.

## Built-in MDX components

| Component | Purpose |
|---|---|
| `<Callout tone="info\|warn\|bad\|good">` | Tinted note block |
| `<Duo>` + `<Panel tone title>` | Two-column comparison |
| `<Timeline>` + `<Step time title>` | Chronological observation notes |
| `<Checklist>` | Unchecked verification list |
| `<Q label="Q4" question="…">` | Collapsible follow-up question |
| `<Tabs>` + `<Tab label="…">` | Accessible tab switcher for bilingual content; first tab active by default, arrow-key navigation, language tabs sync automatically, remembers the selected label in localStorage |
| `<QuestionCard label="题目原文">` | Question statement with rich-text, Markdown, image copy and standalone HTML download; actions include only the active language |
| `<CopyBlock title="…" copyLabel="复制发给候选人">` | Copyable plain-text block; copy includes only the active tab |
| `<TestingDownload label="下载测试数据包" />` | One-click zip download when `questions/<id>/testing/` has files |
| `<Rubric />` | Renders scorecard weights as a table |

Bilingual example:

```mdx
<CopyBlock title="环境准备" copyLabel="复制发给候选人">
  <Tabs>
    <Tab label="中文">面试前请准备好……</Tab>
    <Tab label="English">Please prepare before the interview…</Tab>
  </Tabs>
</CopyBlock>

<QuestionCard label="题目原文">
  <Tabs>
    <Tab label="中文">在这里写中文题目正文……</Tab>
    <Tab label="English">Write the English statement here…</Tab>
  </Tabs>
</QuestionCard>
```

Frontmatter for the example above:

```yaml
titleI18n:
  中文: 中文标题
  English: English title
subtitleI18n:
  中文: 中文副标题
  English: English subtitle
```

All language `<Tabs>` on a page switch together: tabs with the same label set
synchronize automatically, and different label sets can be linked with the same
`sync="…"` value. The selected tab label is persisted to `localStorage` per tab
label set, so the chosen language survives reloads; pass `persist={false}` to
disable or `storageKey="…"` to customize the key. Single-language
`<QuestionCard>` / `<CopyBlock>` without `<Tabs>` keeps working.

Multilingual question statements must also declare `titleI18n` and `subtitleI18n`
in frontmatter, keyed by the `<Tab label="…">` labels, so the hero and the
downloaded standalone HTML show the title and subtitle in the selected language.
Missing translations fail `zhumoben check` and question loading. The HTML download
contains only the localized title, subtitle and active-language statement, with
the page's CSS embedded and the same font links.

The record id is the file name without `.json`. Changing the date, the time or
the candidate renames the file. Deleting moves it to `records/_trash/`.

Full documentation: https://github.com/zhumoben/zhumoben
