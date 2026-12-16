import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { samples } from "../fixtures/labcorp/samples";

const reports = join(import.meta.dir, "../fixtures/labcorp/reports");

type Sample = { id: string; name: string; sha256: string };

function verify(bytes: Uint8Array, sample: Sample) {
  if (!Buffer.from(bytes.subarray(0, 5)).equals(Buffer.from("%PDF-"))) {
    throw new Error("Expected a PDF");
  }
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== sample.sha256) {
    throw new Error(
      `Unexpected SHA-256 ${actual}. Review the sample before replacing it.`,
    );
  }
}

export async function downloadSample(
  sample: Sample,
  directory: string,
  request: (url: string) => Promise<Response>,
) {
  const path = join(directory, `${sample.id}-${sample.name}.pdf`);
  const file = Bun.file(path);
  if (await file.exists()) {
    verify(await file.bytes(), sample);
    return "verified";
  }

  const url = `https://files.labcorp.com/testmenu-d8/sample_reports/${sample.id}.pdf`;
  const response = await request(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);

  const bytes = await response.bytes();
  verify(bytes, sample);
  // Never overwrite a local file, even if another run created it during the request.
  await writeFile(path, bytes, { flag: "wx" });
  return "downloaded";
}

async function main() {
  const ids = Bun.argv.slice(2);
  const unknown = ids.filter(
    (id) => !samples.some((sample) => sample.id === id),
  );
  if (unknown.length) {
    console.error(`Unknown Labcorp test IDs: ${unknown.join(", ")}`);
    process.exitCode = 1;
    return;
  }

  await mkdir(reports, { recursive: true });
  for (const sample of samples) {
    if (ids.length && !ids.includes(sample.id)) continue;
    try {
      const status = await downloadSample(sample, reports, (url) =>
        fetch(url, { signal: AbortSignal.timeout(30_000) }),
      );
      console.log(`${status} ${sample.id}-${sample.name}.pdf`);
    } catch (error) {
      console.error(sample.id, error instanceof Error ? error.message : error);
      process.exitCode = 1;
    }
  }
}

if (import.meta.main) await main();
