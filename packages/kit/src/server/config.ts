import fs from "node:fs";
import path from "node:path";
import { createJiti } from "jiti";
import type { KitConfig } from "../../shared/types.js";

const CONFIG_FILES = [
  "kit.config.ts",
  "kit.config.mts",
  "kit.config.js",
  "kit.config.mjs",
];

export async function loadConfig(cwd: string): Promise<KitConfig> {
  const config = await loadRawConfig(cwd);
  const version = config.version ?? readPackageVersion(cwd);
  return version ? { ...config, version } : config;
}

async function loadRawConfig(cwd: string): Promise<KitConfig> {
  const jsonFile = path.join(cwd, "kit.config.json");
  if (fs.existsSync(jsonFile)) {
    try {
      const config = JSON.parse(fs.readFileSync(jsonFile, "utf8")) as KitConfig;
      return validateConfig(config, "kit.config.json");
    } catch (error) {
      if (error instanceof InvalidConfigError) throw error;
      throw new Error(
        `kit.config.json is not valid JSON: ${(error as Error).message}`,
        {
          cause: error,
        },
      );
    }
  }

  for (const name of CONFIG_FILES) {
    const file = path.join(cwd, name);
    if (!fs.existsSync(file)) continue;
    try {
      const jiti = createJiti(import.meta.url, { interopDefault: true });
      const mod = (await jiti.import(file)) as
        { default?: KitConfig } | KitConfig;
      const config =
        (mod as { default?: KitConfig }).default ?? (mod as KitConfig);
      return validateConfig(config ?? {}, name);
    } catch (error) {
      if (error instanceof InvalidConfigError) throw error;
      throw new Error(`${name} failed to load: ${(error as Error).message}`, {
        cause: error,
      });
    }
  }

  return {};
}

class InvalidConfigError extends Error {}

/** Strips surrounding whitespace and a leading `v`; empty means no version. */
export function normalizeVersion(raw: string): string | undefined {
  const version = raw.trim().replace(/^v/i, "");
  return version.length > 0 ? version : undefined;
}

function readPackageVersion(cwd: string): string | undefined {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(cwd, "package.json"), "utf8"),
    ) as { version?: unknown };
    return typeof pkg.version === "string"
      ? normalizeVersion(pkg.version)
      : undefined;
  } catch {
    return undefined;
  }
}

export function validateConfig(config: KitConfig, source: string): KitConfig {
  const next = { ...config };

  if (config.repoUrl !== undefined) {
    if (typeof config.repoUrl !== "string") {
      throw new InvalidConfigError(
        `${source}: "repoUrl" must be a valid http(s) URL`,
      );
    }

    const repoUrl = config.repoUrl.trim();
    if (repoUrl.length === 0) {
      delete next.repoUrl;
    } else {
      let parsed: URL;
      try {
        parsed = new URL(repoUrl);
      } catch {
        throw new InvalidConfigError(
          `${source}: "repoUrl" must be a valid http(s) URL, got "${repoUrl}"`,
        );
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new InvalidConfigError(
          `${source}: "repoUrl" must be a valid http(s) URL, got "${repoUrl}"`,
        );
      }
      next.repoUrl = repoUrl;
    }
  }

  if (config.version !== undefined) {
    if (typeof config.version !== "string") {
      throw new InvalidConfigError(
        `${source}: "version" must be a non-empty string`,
      );
    }
    const version = normalizeVersion(config.version);
    if (version === undefined) {
      delete next.version;
    } else {
      next.version = version;
    }
  }

  return next;
}
