// Public researchers receive a stand-alone question. Reject obvious
// identifiers and readings before reserving work. This is a demo guard,
// not a de-identification service for real records.
import { clientContext } from "../types/client";
import type { Client } from "../types/auth";

const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function aiPublicQuestion(
  question: string,
  client: Pick<Client, "displayName" | "context">,
) {
  const context = clientContext.parse(client.context);
  const query = " " + normalize(question) + " ";
  const privateText = [
    ...normalize(client.displayName ?? "").split(" "),
    context.birthDate,
    context.notes,
    ...context.fields.map((field) => field.value),
  ];
  if (
    privateText.some(
      (text) =>
        text &&
        normalize(text).length > 2 &&
        query.includes(" " + normalize(text) + " "),
    )
  )
    return false;
  // Allow broad age bands, but keep exact dates, contact information,
  // filenames, record identifiers and measured values out of search.
  return !/@|\.pdf\b|https?:|\b[\da-f]{8}-[\da-f-]{27}\b|\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|\d{6,}|\d+\.\d+|\d\s*(?:%|[µμmunpfk]?g\s*\/|[µμmunp]?mol\s*\/|mmhg|years? old|[- ]year[- ]old)/i.test(
    question,
  );
}
