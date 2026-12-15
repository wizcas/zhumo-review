# 题库

每个子目录是一道题：

- `question.mdx` — frontmatter（标题、副标题、`titleI18n` / `subtitleI18n` 多语言标题、`role` 岗位、难度、标签…）+ 正文
- `scorecard.json` — 评分维度、分值、档位，以及可选的现场记录（`observations`）和手动记录字段（`recordFields`）
- `testing/` — 可选；放测试数据文件，题目页会出现「下载测试数据包」按钮

新建：`npx zhumo new-question <id>`
校验：`npx zhumo check [id]`

新题目会自带中英文 `<QuestionCard>`（内部用 `<Tabs>` / `<Tab label="中文" lang="zh">` 切换，支持复制和下载当前语言的独立 HTML）、可复制的环境准备 `<CopyBlock>`（同样用 `<Tabs>` 切换）和测试数据下载入口 `<TestingDownload />`。题面有多种语言时，`titleI18n` / `subtitleI18n` 使用标准 i18n 语言代码（如 `zh`、`en`）作为 key，并包含所有 `<Tab lang="…">` 对应语言的标题和副标题，否则 `zhumo check` 会报错。
**特殊规则**：所有给候选人看的题目描述类内容（包括独立成节的扩展题、补充材料等）都必须放进 `<QuestionCard>`，而不是只限定于 `## 题目` 一节，以便每块内容都有和题面一致的复制、截图、下载按钮，且不会和主题面混在一起。
可用 agent skill：`.agents/skills/zhumo-question/SKILL.md`。
