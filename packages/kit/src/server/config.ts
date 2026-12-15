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

export function validateConfig(config: KitConfig, source: string): KitConfig {
  if (config.repoUrl === undefined) return config;
  if (typeof config.repoUrl !== "string") {
    throw new InvalidConfigError(
      `${source}: "repoUrl" must be a valid http(s) URL`,
    );
  }

  const repoUrl = config.repoUrl.trim();
  if (repoUrl.length === 0) {
    return { ...config, repoUrl: undefined };
  }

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

  return { ...config, repoUrl };
}
