import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadAllQuestions, loadQuestion, toMeta } from "./server/questions.js";

const tempDirs: string[] = [];

async function makeProject(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "zhumo-modules-"));
  tempDirs.push(root);
  await fs.mkdir(path.join(root, "questions", "demo"), { recursive: true });
  await fs.mkdir(path.join(root, "modules", "shared-review"), {
    recursive: true,
  });
  await fs.mkdir(path.join(root, "modules", "shared-playbook"), {
    recursive: true,
  });

  await fs.writeFile(
    path.join(root, "questions", "demo", "question.mdx"),
    `---\ntitle: Demo\ntags: [golang]\n---\n\n## Demo\n\nBody.\n`,
  );
  await fs.writeFile(
    path.join(root, "questions", "demo", "scorecard.json"),
    JSON.stringify({
      version: 1,
      max: 100,
      groups: [
        {
          id: "core",
          title: "Core",
          items: [{ id: "core-item", label: "Core", max: 85 }],
        },
      ],
      bands: [
        { min: 0, max: 59, label: "No", tone: "red" },
        { min: 60, max: 100, label: "Yes", tone: "green" },
      ],
    }),
  );

  await fs.writeFile(
    path.join(root, "modules", "shared-review", "module.json"),
    JSON.stringify({
      id: "shared-review",
      title: "Shared review",
      kind: "scored",
      attach: { tags: ["golang"] },
    }),
  );
  await fs.writeFile(
    path.join(root, "modules", "shared-review", "content.mdx"),
    `## Shared review\n\nRead the code.\n`,
  );
  await fs.writeFile(
    path.join(root, "modules", "shared-review", "scorecard.json"),
    JSON.stringify({
      version: 1,
      max: 15,
      groups: [
        {
          id: "review",
          title: "Review",
          items: [{ id: "review-item", label: "Review", max: 15 }],
        },
      ],
    }),
  );

  await fs.writeFile(
    path.join(root, "modules", "shared-playbook", "module.json"),
    JSON.stringify({
      id: "shared-playbook",
      title: "Shared playbook",
      kind: "playbook",
      attach: { tags: ["golang"] },
      collapsed: true,
    }),
  );
  await fs.writeFile(
    path.join(root, "modules", "shared-playbook", "content.mdx"),
    `## Shared playbook\n\nAsk when relevant.\n`,
  );

  return root;
}

afterEach(async () => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("shared modules", () => {
  it("attaches modules by tag and merges scored groups into the effective scorecard", async () => {
    const root = await makeProject();
    const question = await loadQuestion(root, "demo");

    expect(question.scorecard.groups).toHaveLength(2);
    expect(question.scorecard.groups[1]?.items[0]?.max).toBe(15);
    expect(question.scorecard.max).toBe(100);
    expect(question.modules.map((module) => module.id)).toEqual([
      "shared-playbook",
      "shared-review",
    ]);
  });

  it("exposes attached module metadata to the app", async () => {
    const root = await makeProject();
    const meta = toMeta(await loadQuestion(root, "demo"));

    expect(meta.modules).toEqual([
      {
        id: "shared-playbook",
        title: "Shared playbook",
        kind: "playbook",
        collapsed: true,
        chapters: [{ id: "shared-playbook", title: "Shared playbook" }],
      },
      {
        id: "shared-review",
        title: "Shared review",
        kind: "scored",
        chapters: [{ id: "shared-review", title: "Shared review" }],
      },
    ]);
  });

  it("rejects a scorecard whose base and attached scores do not add up", async () => {
    const root = await makeProject();
    const file = path.join(root, "questions", "demo", "scorecard.json");
    const card = JSON.parse(await fs.readFile(file, "utf8")) as {
      groups: Array<{ items: Array<{ max: number }> }>;
    };
    card.groups[0]!.items[0]!.max = 80;
    await fs.writeFile(file, JSON.stringify(card));

    await expect(loadAllQuestions(root)).rejects.toThrow(/add up to 95/);
  });

  it("does not attach modules when the question has no matching tag", async () => {
    const root = await makeProject();
    const file = path.join(root, "questions", "demo", "question.mdx");
    const source = await fs.readFile(file, "utf8");
    await fs.writeFile(file, source.replace("[golang]", "[python]"));
    const scorecardFile = path.join(
      root,
      "questions",
      "demo",
      "scorecard.json",
    );
    const card = JSON.parse(await fs.readFile(scorecardFile, "utf8")) as {
      groups: Array<{ items: Array<{ max: number }> }>;
    };
    card.groups[0]!.items[0]!.max = 100;
    await fs.writeFile(scorecardFile, JSON.stringify(card));

    const question = await loadQuestion(root, "demo");
    expect(question.modules).toEqual([]);
    expect(question.scorecard.groups).toHaveLength(1);
  });
});
