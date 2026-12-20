import { z } from "zod";
import { isLanguageCode } from "../shared/i18n.js";
import type {
  ModuleManifest,
  ModuleScorecard,
  Scorecard,
} from "../shared/types.js";

const toneSchema = z.enum([
  "accent",
  "gold",
  "green",
  "purple",
  "blue",
  "amber",
  "gray",
  "red",
]);

export const scoreItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  max: z.number().int().positive(),
  fullCredit: z.string().optional(),
});

export const scoreGroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  items: z.array(scoreItemSchema).min(1),
});

export const observationItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  negative: z.boolean().optional(),
  input: z.boolean().optional(),
  inputPlaceholder: z.string().optional(),
});

export const observationGroupSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  items: z.array(observationItemSchema).min(1),
});

export const recordFieldSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(["text", "textarea"]).default("textarea"),
  placeholder: z.string().optional(),
});

export const bandSchema = z.object({
  min: z.number().int().min(0),
  max: z.number().int().min(0),
  label: z.string().min(1),
  tone: toneSchema.default("gray"),
});

function makeScorecardSchema(requireOwnSum: boolean) {
  return z
    .object({
      version: z.literal(1),
      max: z.number().int().positive(),
      groups: z.array(scoreGroupSchema).min(1),
      bands: z.array(bandSchema).min(1),
      observations: z.array(observationGroupSchema).optional(),
      recordFields: z.array(recordFieldSchema).optional(),
    })
    .superRefine((card, ctx) => {
      const seen = new Set<string>();
      const seenGroups = new Set<string>();
      let sum = 0;

      const claim = (id: string, kind: string) => {
        if (seen.has(id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate ${kind} id "${id}"`,
          });
        }
        seen.add(id);
      };

      for (const group of card.groups) {
        if (seenGroups.has(group.id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate score group id "${group.id}"`,
          });
        }
        seenGroups.add(group.id);
        for (const item of group.items) {
          claim(item.id, "score item");
          sum += item.max;
        }
      }

      for (const group of card.observations ?? []) {
        if (seenGroups.has(group.id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate group id "${group.id}"`,
          });
        }
        seenGroups.add(group.id);
        for (const item of group.items) {
          claim(item.id, "observation item");
        }
      }

      for (const field of card.recordFields ?? []) {
        claim(field.id, "record field");
      }

      if (requireOwnSum && sum !== card.max) {
        ctx.addIssue({
          code: "custom",
          message: `items add up to ${sum}, but "max" is ${card.max}`,
        });
      }

      const bands = [...card.bands].sort((a, b) => a.min - b.min);
      let cursor = 0;
      for (const band of bands) {
        if (band.min !== cursor) {
          ctx.addIssue({
            code: "custom",
            message: `bands must cover 0..${card.max} without gaps: expected a band starting at ${cursor}, found ${band.min}`,
          });
          return;
        }
        cursor = band.max + 1;
      }
      if (cursor !== card.max + 1) {
        ctx.addIssue({
          code: "custom",
          message: `bands must cover 0..${card.max}: coverage stops at ${cursor - 1}`,
        });
      }
    });
}

export const scorecardSchema = makeScorecardSchema(true);

/** Question scorecards may reserve part of `max` for automatically attached scored modules. */
export const baseScorecardSchema = makeScorecardSchema(false);

export const moduleScorecardSchema = z
  .object({
    version: z.literal(1),
    max: z.number().int().positive(),
    groups: z.array(scoreGroupSchema).min(1),
  })
  .superRefine((card, ctx) => {
    const seen = new Set<string>();
    const seenGroups = new Set<string>();
    let sum = 0;

    for (const group of card.groups) {
      if (seenGroups.has(group.id)) {
        ctx.addIssue({
          code: "custom",
          message: `duplicate score group id "${group.id}"`,
        });
      }
      seenGroups.add(group.id);
      for (const item of group.items) {
        if (seen.has(item.id)) {
          ctx.addIssue({
            code: "custom",
            message: `duplicate score item id "${item.id}"`,
          });
        }
        seen.add(item.id);
        sum += item.max;
      }
    }

    if (sum !== card.max) {
      ctx.addIssue({
        code: "custom",
        message: `items add up to ${sum}, but "max" is ${card.max}`,
      });
    }
  });

export const moduleManifestSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9._-]+$/, "invalid module id"),
  title: z.string().min(1),
  kind: z.enum(["scored", "playbook"]),
  attach: z
    .object({
      tags: z.array(z.string()).optional(),
      questionIds: z.array(z.string()).optional(),
    })
    .optional(),
  collapsed: z.boolean().optional(),
});

const localizedTextSchema = z
  .record(z.string(), z.string())
  .superRefine((map, ctx) => {
    for (const [key, value] of Object.entries(map)) {
      if (!isLanguageCode(key)) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message:
            'language key must be a standard i18n code such as "zh" or "en"',
        });
      }
      if (value.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "translation must not be empty",
        });
      }
    }
  });

export const frontmatterSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  role: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  titleI18n: localizedTextSchema.optional(),
  subtitleI18n: localizedTextSchema.optional(),
  level: z.string().optional(),
  levelLabel: z.string().optional(),
  duration: z.string().optional(),
  stack: z.string().optional(),
  format: z.string().optional(),
  tags: z.array(z.string()).default([]),
  summary: z.string().optional(),
});

export type ValidScorecard = Scorecard;

export function parseScorecard(raw: unknown): Scorecard {
  const result = scorecardSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map(
        (issue) => `  · ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`invalid scorecard:\n${detail}`);
  }
  return result.data as Scorecard;
}

export function parseBaseScorecard(raw: unknown): Scorecard {
  const result = baseScorecardSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map(
        (issue) => `  · ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`invalid scorecard:\n${detail}`);
  }
  return result.data as Scorecard;
}

export function parseModuleManifest(raw: unknown): ModuleManifest {
  const result = moduleManifestSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map(
        (issue) => `  · ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`invalid module manifest:\n${detail}`);
  }
  return result.data;
}

export function parseModuleScorecard(raw: unknown): ModuleScorecard {
  const result = moduleScorecardSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map(
        (issue) => `  · ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`invalid module scorecard:\n${detail}`);
  }
  return result.data;
}

export function parseFrontmatter(
  raw: unknown,
): z.infer<typeof frontmatterSchema> {
  const result = frontmatterSchema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues
      .map(
        (issue) => `  · ${issue.path.join(".") || "(root)"}: ${issue.message}`,
      )
      .join("\n");
    throw new Error(`invalid question frontmatter:\n${detail}`);
  }
  return result.data;
}
