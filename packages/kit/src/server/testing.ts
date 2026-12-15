import fs from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import type { QuestionTestingInfo } from "../../shared/types.js";

export interface TestingEntry {
  /** Archive path, always starting with `testing/` and using forward slashes. */
  name: string;
  data: Buffer;
  mtime: Date;
}

export function testingDirFor(questionDir: string): string {
  return path.join(questionDir, "testing");
}

/** Recursively list files under `questions/<id>/testing/` without following symlinks. */
async function listTestingFiles(
  questionDir: string,
): Promise<Array<{ relative: string; full: string; bytes: number }>> {
  const root = testingDirFor(questionDir);
  if (!fs.existsSync(root)) return [];

  const files: Array<{ relative: string; full: string; bytes: number }> = [];

  async function walk(dir: string, prefix: string): Promise<void> {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(full, relative);
      } else if (entry.isFile()) {
        const stat = await fs.promises.stat(full);
        files.push({ relative, full, bytes: stat.size });
      }
    }
  }

  await walk(root, "");
  files.sort((a, b) => a.relative.localeCompare(b.relative));
  return files;
}

export async function testingInfo(
  questionDir: string,
): Promise<QuestionTestingInfo | undefined> {
  const files = await listTestingFiles(questionDir);
  if (files.length === 0) return undefined;
  return {
    fileCount: files.length,
    bytes: files.reduce((sum, file) => sum + file.bytes, 0),
  };
}

export async function collectTestingEntries(
  questionDir: string,
): Promise<TestingEntry[]> {
  const files = await listTestingFiles(questionDir);
  const entries: TestingEntry[] = [];
  for (const file of files) {
    const [data, stat] = await Promise.all([
      fs.promises.readFile(file.full),
      fs.promises.stat(file.full),
    ]);
    entries.push({
      name: `testing/${file.relative}`,
      data,
      mtime: stat.mtime,
    });
  }
  return entries;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (let index = 0; index < data.length; index += 1) {
    crc = CRC_TABLE[(crc ^ data[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const when = date.getTime() < Date.UTC(1980, 0, 1) ? new Date() : date;
  const year = Math.max(1980, when.getFullYear());
  const time =
    (when.getHours() << 11) |
    (when.getMinutes() << 5) |
    Math.floor(when.getSeconds() / 2);
  const day =
    ((year - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  return { time, date: day };
}

/** Build a standard ZIP archive (UTF-8 names, deflate when it helps, store otherwise). */
export function createZip(
  entries: Array<{ name: string; data: Buffer; mtime?: Date }>,
): Buffer {
  if (entries.length > 0xffff) {
    throw new Error("too many files for a zip archive");
  }

  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name.replace(/\\/g, "/"), "utf8");
    const data = entry.data;
    const compressed = deflateRawSync(data);
    const useDeflate = compressed.length < data.length;
    const payload = useDeflate ? compressed : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const stamp = dosDateTime(entry.mtime ?? new Date());

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(stamp.time, 10);
    local.writeUInt16LE(stamp.date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    localChunks.push(local, name, payload);
    const localOffset = offset;
    offset += local.length + name.length + payload.length;

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(stamp.time, 12);
    central.writeUInt16LE(stamp.date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(localOffset, 42);

    centralChunks.push(central, name);
  }

  const centralDirectory = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirectory, eocd]);
}
