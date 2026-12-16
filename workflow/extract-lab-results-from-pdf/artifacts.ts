/**
 * Save the pages, model answers and review notes for one run. Keeping the
 * original answers lets us try a different way of checking them without
 * paying the model to read the PDF again.
 *
 * An artifact is simply a file left behind by a step. It could be a picture
 * of page 3, the second reader’s answer about that page, or a list of
 * questions that still need review. The folder tells us which run produced
 * the file.
 *
 * A filename alone cannot tell us whether someone replaced a PDF or changed a
 * picture. The hash function gives the contents a fingerprint. The steps in
 * steps.ts compare fingerprints before using saved work, so two files called
 * “page 3” cannot be mistaken for each other on the strength of the name
 * alone.
 */

import { get, put, list } from "@vercel/blob";
import { existsSync } from "node:fs";
import { readdir, mkdir, rename, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { FatalError } from "workflow";

export const hash = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

// Hosted jobs use private object keys. Local jobs always use absolute
// paths. Keep this choice in the job so a retry uses the same storage.
const hosted = (path: string) => path.startsWith("admin-extractions/");

export async function bytesAt(path: string) {
  if (!hosted(path))
    return readFile(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT")
        throw new FatalError("Missing extraction file " + path);
      throw error;
    });
  const result = await get(path, { access: "private", useCache: false });
  if (result?.statusCode !== 200)
    throw new FatalError("Missing private extraction file");
  return Buffer.from(await new Response(result.stream).arrayBuffer());
}

export async function exists(path: string) {
  if (!hosted(path)) return existsSync(path);
  const result = await list({ prefix: path, limit: 1 });
  return result.blobs[0]?.pathname === path;
}

// Only list the small run records. The original PDFs and hundreds of
// intermediate files live under a different prefix.
export async function recordNames(dir: string) {
  if (!hosted(dir)) return existsSync(dir) ? readdir(dir) : [];
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: dir + "/", cursor });
    names.push(...page.blobs.map((b) => b.pathname.slice(dir.length + 1)));
    cursor = page.cursor;
  } while (cursor);
  return names;
}

// Finish writing to a temporary file before giving it the final name. If the
// program stops halfway through, the next run cannot mistake a partial answer
// for a complete one.
export async function save(path: string, value: unknown) {
  const body =
    value instanceof Uint8Array ? value : JSON.stringify(value, null, 2);
  if (hosted(path)) {
    await put(path, typeof body === "string" ? body : Buffer.from(body), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID();
  await writeFile(temp, body);
  await rename(temp, path);
}

export async function read(path: string) {
  // Let temporary network and disk errors reach the SDK. Once the bytes
  // have arrived, retrying the same broken JSON cannot repair it.
  const bytes = await bytesAt(path);
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw new FatalError("Invalid artifact " + path);
  }
}
