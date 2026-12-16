/**
 * Both upload forms use the same reviewed PDFs. Vite embeds their bytes in
 * the server bundle, so a deployed function needs neither a checkout nor a
 * public file URL. Only the label and test number go into the page data.
 */
import { error } from "@sveltejs/kit";
import { createHash } from "node:crypto";
import { samples } from "../../../../fixtures/labcorp/samples";

const files = import.meta.glob<string>(
  "../../../../fixtures/labcorp/reports/*.pdf",
  { query: "?inline", import: "default", eager: true },
);

export const fixtures = samples.map(({ id, name }) => ({
  id,
  name: name.replaceAll("-", " "),
}));

// Never turn form input into a path. The manifest supplies both the name
// and the checksum, including leading zeroes in Labcorp test numbers.
export function fixturePdf(id: string) {
  const sample = samples.find((sample) => sample.id === id);
  if (!sample) return;
  const filename = sample.id + "-" + sample.name + ".pdf";
  const uri = Object.entries(files).find(([path]) =>
    path.endsWith("/" + filename),
  )?.[1];
  if (!uri) error(503, "Sample PDF unavailable.");
  const bytes = Buffer.from(uri.split(",")[1], "base64");
  if (createHash("sha256").update(bytes).digest("hex") !== sample.sha256)
    error(503, "Sample PDF checksum mismatch.");
  return { filename, bytes };
}
