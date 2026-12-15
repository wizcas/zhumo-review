# Zhumo Review

Local-first interview question bank and scorecard. Questions and score records
are files in your own repository; Zhumo Review is the viewer and the scoring tool. The npm package is `zhumo-review`; the command is `zhumo`.

```bash
npm create zhumo-review@latest my-interviews
cd my-interviews
pnpm install
pnpm dev        # http://localhost:5901
```

Or add it to an existing data project:

```bash
pnpm add -D zhumo-review
npx zhumo init
npx zhumo dev
```

## Commands

| Command | What it does |
|---|---|
| `zhumo dev` | Local server on 5901, reads `questions/` from the cwd |
| `zhumo build` | Static build into `dist/` |
| `zhumo serve` | Serve `dist/` with the records API on 5900 |
| `zhumo init` | Scaffold `questions/`, `records/`, `kit.config.ts` |
| `zhumo new-question <id>` | Create a question folder from the template |
| `zhumo check [id]` | Validate frontmatter, scorecard.json and MDX compilation |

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
`.agents/skills/zhumo-question/SKILL.md` skill generates complete questions
from a description or an existing HTML/Markdown report.

## Built-in MDX components

| Component | Purpose |
|---|---|
| `<Callout tone="info\|warn\|bad\|good">` | Tinted note block |
| `<Duo>` + `<Panel tone title>` | Two-column comparison |
| `<Timeline>` + `<Step time title>` | Chronological observation notes |
| `<Checklist>` | Unchecked verification list |
| `<Q label="Q4" question="…">` | Collapsible follow-up question |
| `<Tabs>` + `<Tab label="中文" lang="zh">` | Accessible tab switcher for bilingual content; `label` is the display text, `lang` is the standard i18n language code; first tab active by default, arrow-key navigation, language tabs sync automatically, remembers the selected label in localStorage |
| `<QuestionCard label="题目原文">` | Question statement with rich-text, Markdown, image copy and standalone HTML download; actions include only the active language |
| `<CopyBlock title="…" copyLabel="复制发给候选人">` | Copyable plain-text block; copy includes only the active tab |
| `<TestingDownload label="下载测试数据包" />` | One-click zip download when `questions/<id>/testing/` has files |
| `<Rubric />` | Renders scorecard weights as a table |

Bilingual example:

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

Frontmatter for the example above (keys are standard i18n language codes matching
each `<Tab lang="…">`):

```yaml
titleI18n:
  zh: 中文标题
  en: English title
subtitleI18n:
  zh: 中文副标题
  en: English subtitle
```

All language `<Tabs>` on a page switch together: tabs with the same label set
synchronize automatically, and different label sets can be linked with the same
`sync="…"` value. The selected tab label is persisted to `localStorage` per tab
label set, so the chosen language survives reloads; pass `persist={false}` to
disable or `storageKey="…"` to customize the key. Single-language
`<QuestionCard>` / `<CopyBlock>` without `<Tabs>` keeps working.

Multilingual question statements must also declare `titleI18n` and `subtitleI18n`
in frontmatter, keyed by the `<Tab lang="…">` language codes, so the hero and the
downloaded standalone HTML show the title and subtitle in the selected language.
Missing `lang` attributes or translations fail `zhumo check` and question
loading. The HTML download
contains only the localized title, subtitle and active-language statement, with
the page's CSS embedded and the same font links.

The record id is the file name without `.json`. Changing the date, the time or
the candidate renames the file. Deleting moves it to `records/_trash/`.

Full documentation: https://github.com/wizcas/zhumo-review
