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

import { mkdir, rename, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { FatalError } from "workflow";

export const hash = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

// Finish writing to a temporary file before giving it the final name. If the
// program stops halfway through, the next run cannot mistake a partial answer
// for a complete one.
export async function save(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const temp = path + "." + randomUUID();
  await writeFile(
    temp,
    value instanceof Uint8Array ? value : JSON.stringify(value, null, 2),
  );
  await rename(temp, path);
}

export async function read(path: string) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new FatalError("Missing or invalid artifact " + path);
  }
}
