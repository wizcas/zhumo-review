# 题库

每个子目录是一道题：

- `question.mdx` — frontmatter（标题、难度、标签…）+ 正文
- `scorecard.json` — 评分维度、分值、档位，以及可选的现场记录（`observations`）和手动记录字段（`recordFields`）
- `testing/` — 可选；放测试数据文件，题目页会出现「下载测试数据包」按钮

新建：`npx zhumoben new-question <id>`
校验：`npx zhumoben check [id]`

新题目会自带中英文 `<QuestionCard>`（内部用 `<Tabs>` / `<Tab>` 切换）、可复制的环境准备 `<CopyBlock>`（同样用 `<Tabs>` 切换）和测试数据下载入口 `<TestingDownload />`。
可用 agent skill：`.agents/skills/zhumoben-question/SKILL.md`。
