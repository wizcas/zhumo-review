---
name: zhumo-question
description: "为朱墨本（Zhumo Review）题库新增、重写或导入题目。用户给出题目要求或 HTML/Markdown 报告时，一步生成基本可用的 questions/<id>/question.mdx 和 scorecard.json，包含中英文题面、可复制的环境准备、打分卡、现场记录、手动记录字段和测试数据下载入口。"
---

# 朱墨本（Zhumo Review）题目生成

目标：把用户的题目要求（或已有 HTML / Markdown / 文档）转成 Zhumo Review 数据项目里的题目，并保证 `npx zhumo check <id>` 通过。

## 特殊规则：候选人可见内容一律放进 `<QuestionCard>`

所有给候选人看的题目描述类内容都必须放进 `<QuestionCard>`，不只限于 `## 题目` 一节的题面。比如独立成节的扩展题（`## 扩展题`）、补充材料、附录题目等，也要分别用 `<QuestionCard label="…">` 包起来，内部仍用 `<Tabs>` 切换语言，这样每块候选内容都有和题面一致的复制富文本 / Markdown / 图片 / 下载独立 HTML 按钮，并且不会和主题面混在一起复制或下载。面试官可见的考察要点、评分标准、参考答案、追问、probe 等不放进 `<QuestionCard>`。

## 工作目录与边界

- 在 Zhumo Review 数据项目根目录操作：应能看到 `questions/`、`records/`、`kit.config.ts`（或 `package.json` 里依赖 `zhumo-review`）。
- 只改 `questions/<id>/` 下与该题目相关的文件，不要改其他题目、`records/` 或 demo 示例，除非用户明确要求。
- 仓库本身是 Zhumo Review 开发仓库时，除非用户指定，否则不要在 `examples/demo/questions/` 里新增题目。

## 流程

1. **确定 id**：用简短的小写英文/数字/连字符 slug，例如 `dialectmark-tokenizer`。只允许 `[a-zA-Z0-9._-]`。目录已存在时先确认，不要直接覆盖。
2. **补齐关键信息**（能从用户输入或源文件推导的就不要反复追问）：
   - 标题、副标题、岗位（`role`，每个题目只属于一个岗位，例如 前端工程师 / 后端工程师；未指定时写 `未分类`）、难度（`level` 如 L3，`levelLabel` 如 中级）、时长、技术栈、形式、标签、一句话 summary
   - 每种题面语言的标题和副标题（写入 `titleI18n` / `subtitleI18n`，key 使用标准 i18n 语言代码如 `zh`、`en`、`zh-CN`，与题面 `<Tab label="…" lang="…">` 的 `lang` 属性一致；`label` 继续显示“中文”“English”等自然语言）；用户没提供时由你直接翻译或编写补齐，不要留空，完成后告诉用户已补充哪些语言的标题/副标题
   - 候选人题目要求（中文 + 英文两版）
   - 环境准备内容（面试前发给候选人的准备事项）
   - 评分维度、分值、每项满分标准（`fullCredit`）
   - 现场记录勾选项（按维度分组，可选负向项）
   - 手动记录字段（自由文本，按题目需要 2–5 个）
   - 是否有测试数据文件；如果有，放进 `questions/<id>/testing/`
3. **创建脚手架**（推荐）：
   ```bash
   npx zhumo new-question <id>
   ```
   然后编辑 `questions/<id>/question.mdx` 和 `scorecard.json`。也可以直接写文件，但格式必须与模板一致。
4. **写 `question.mdx`**，至少包含：
   - frontmatter 的 `role`：填写该题所属岗位；每个题目只属于一个岗位，不要写成数组。用户没有指定时保留 `未分类`。
   - frontmatter 的 `titleI18n` / `subtitleI18n`：为题目里出现的每一种语言提供标题和副标题，key 使用标准 i18n 语言代码（如 `zh`、`en`），与题面 `<Tab lang="…">` 一致。只改已有题目、给题目新增语言时，也要同步给新语言补上 `<Tab label="…" lang="…">` 的 `lang` 以及对应标题和副标题，不能只加正文 Tab。
   - `## 面试安排`：用一个 `<CopyBlock title="环境准备" copyLabel="复制发给候选人">` 包裹环境准备，内部用 `<Tabs>` 和两个 `<Tab>`（`<Tab label="中文" lang="zh">` / `<Tab label="English" lang="en">`）切换中英文；如果需要，再加开场话术 `<Callout>`。
   - `## 题目`：
     - 用一个 `<QuestionCard label="题目原文">`，内部用 `<Tabs>` 和两个 `<Tab>`（`<Tab label="中文" lang="zh">` / `<Tab label="English" lang="en">`）切换中英文；英文版的规则、示例、要求与中文一致，不要平铺两个 `<QuestionCard>`
     - `<TestingDownload label="下载测试数据包" />`（没有 `testing/` 文件时自动不显示）
   - 其他候选人可见的题目描述类章节（如 `## 扩展题`）：同样用单独的 `<QuestionCard label="扩展题">` 包裹，内部用 `<Tabs>` 切换中英文，不要直接把内容裸放在 section 里；面试官可见的备注放在卡片之外
   - `## 考察要点`、`## 评分标准`（含 `<Rubric />`）、`## 参考答案`、`## 追问`、`## 红旗与绿旗`、`## 现场操作手册` 等（按题目取舍）
5. **写 `scorecard.json`**：见下方 schema 与约束。
6. **可选测试数据**：把要给候选人的文件放到 `questions/<id>/testing/`（保留子目录结构）。不要放参考答案、隐藏 probe 期望输出等泄露内容。
7. **校验**：
   ```bash
   npx zhumo check <id>
   ```
   有错必须修到通过。也可以 `npx zhumo dev` 打开页面和评分表检查。

## `question.mdx` 可用组件

| 组件 | 用法 |
| --- | --- |
| `<Tabs>` + `<Tab label="中文" lang="zh">` / `<Tab label="English" lang="en">` | 内置 Tab 切换；`label` 是页面显示的自然语言，`lang` 是标准 i18n 语言代码（`zh`、`en`、`zh-CN` 等，多语言题面必填）；默认选中第一个，选中语言会记入 localStorage（刷新后保持）；所有同标签语言 `<Tabs>` 自动联动；复制/截图只包含当前激活 Tab；不同标签集合可用同一 `sync="lang"` 联动 |
| `<QuestionCard label="…">` | 候选人可见的题目描述卡片（所有给候选人看的题目描述类内容都应放进 QuestionCard，不只是 `## 题目`），自带复制富文本 / Markdown / 图片 / 下载独立 HTML；中英文放在同一个卡片内的 `<Tabs>` 中，复制和下载只读取当前激活语言；下载的 HTML 包含当前语言的标题、副标题和卡片正文（标题/副标题来自 frontmatter 的 `titleI18n` / `subtitleI18n`）；单语言也可直接写内容 |
| `<CopyBlock title="…" copyLabel="复制发给候选人">` | 任意可复制区块，按钮把内容转成纯文本复制；用于环境准备、开场话术等，中英文同样放在内部 `<Tabs>` 中 |
| `<TestingDownload label="下载测试数据包" />` | 有 `testing/` 文件时显示一键下载 zip |
| `<Callout tone="info\|good\|warn\|bad">` | 提示块 |
| `<Duo>` + `<Panel tone="good\|bad" title="…">` | 两栏对比（绿旗 / 红旗） |
| `<Timeline>` + `<Step time="…" title="…">` | 时间轴 / 流程 |
| `<Checklist>` | 清单列表 |
| `<Q label="Q1" question="…" open>` | 可折叠追问 |
| `<Rubric />` | 根据 `scorecard.json` 渲染评分表 |

Markdown 支持 GFM 表格、列表、代码块、链接等。注意中文强调标点问题：写 `**核心判据**：内容`，不要写 `**核心判据：**内容`（后者不会渲染成加粗）。

## `scorecard.json` 格式

```json
{
  "version": 1,
  "max": 100,
  "groups": [
    {
      "id": "core",
      "title": "核心实现",
      "items": [
        { "id": "impl", "label": "实现正确", "max": 40, "fullCredit": "满分标准 / 理由提示" }
      ]
    }
  ],
  "bands": [
    { "min": 90, "max": 100, "label": "Strong Senior", "tone": "gold" },
    { "min": 75, "max": 89, "label": "Senior", "tone": "green" },
    { "min": 60, "max": 74, "label": "Borderline", "tone": "amber" },
    { "min": 0, "max": 59, "label": "No Hire", "tone": "red" }
  ],
  "observations": [
    {
      "id": "process",
      "title": "过程观察",
      "items": [
        { "id": "restate", "label": "先复述理解与思路" },
        { "id": "blind-ai", "label": "只贴题面 / 全盘接受 AI 结果", "negative": true }
      ]
    }
  ],
  "recordFields": [
    {
      "id": "prompt-quote",
      "label": "候选人提示词摘录",
      "type": "textarea",
      "placeholder": "记录关键提示词或多轮对话过程"
    }
  ]
}
```

约束：

- 所有 `items[].max` 之和必须等于顶层 `max`。
- `bands` 必须从 `0` 到 `max` 连续覆盖，不能有缺口或重叠；`tone` 可选 `accent | gold | green | purple | blue | amber | gray | red`。
- `observations`、`recordFields` 都可选；省略时评分表不显示对应区域。
- `observations` 适合放“只记事实、不计分”的现场观察项；`negative: true` 会标红显示。
- 现场记录项需要手动填写时设置 `input: true`（可选 `inputPlaceholder`），会带行内输入框，值存到 `manual[item.id]` 并随导出。
- `recordFields` 适合放需要手填的记录项：`type` 为 `text` 或 `textarea`（默认 `textarea`）。
- 所有评分项 id、现场记录项 id、记录字段 id 必须全局唯一（同组 id 也不能重复）。
- `fullCredit` 写清楚该项拿满分的标准，供页面评分表和评分者参考。

## 从 HTML / Markdown 报告导入

- 候选人可见部分（题面、规则、示例、要求）放进一个 `<QuestionCard label="题目原文">`；有英文题面时在卡片内用 `<Tabs>` 包住中文 `<Tab label="中文" lang="zh">` 和英文 `<Tab label="English" lang="en">`，不要平铺两个 `<QuestionCard>`。同时补齐 `titleI18n` / `subtitleI18n` 的标准语言代码 key（如 `zh` / `en`）对应的标题和副标题；源文件没提供英文标题/副标题时，根据内容翻译补齐。扩展题等独立成节的候选人可见内容，也分别用 `<QuestionCard label="扩展题">` 等包裹，内部同样用 `<Tabs>` 切换中英文。
- 面试前环境准备放进 `<CopyBlock>`，内部同样用 `<Tabs>` 切换中文 / English 两个 `<Tab>`，保证候选人复制当前语言即可。
- 原页面的评分维度 / 分值 / 看什么 → `groups`、`items`、`fullCredit`、`bands`。
- 原页面的现场记录勾选表 → `observations`（按原维度分组，负向项加 `negative: true`）。
- 需要手写的备注区 → `recordFields`。
- 原页面的隐藏要点、探针、参考答案、追问、附录 → 面试官可见的正文区块（可用 `<Q>` 折叠）。
- 去掉单页 HTML 里的脚本、语言切换按钮、localStorage 逻辑；页面交互由 Zhumo Review 自带组件和评分表提供。
