// Resolve every lab reference through the conversation owner. Only verified
// fields from this extraction may support a numeric answer in chat.
import { z } from "zod";
import type { Database } from "../db/connection";
import { aiClientScope, aiReported } from "./ai-client";
import { aiCompareSeries } from "./ai-comparisons";
import {
  labDocumentSchema,
  type Collection,
  type LabReport,
  type ReportedField,
} from "../types/lab-report";
import {
  aiEvidence,
  type AiObservationFilter,
  type AiReading,
  type aiReportPair,
  type aiSourceRequest,
} from "../types/ai-labs";

function collectionDate(collection: Collection, lab?: string) {
  const value = collection.collected;
  const raw = aiReported(value.original);
  if (!raw) return;
  if (value.iso) return value.iso;
  if (z.iso.date().safeParse(raw).success) return raw;
  // Labcorp's reviewed US samples use month/day/year. Avoid guessing the
  // order of ambiguous slash dates from an unfamiliar laboratory.
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (
    !match ||
    (!/labcorp|laboratory corporation of america/i.test(lab ?? "") &&
      Number(match[2]) <= 12)
  )
    return;
  return z.iso
    .date()
    .safeParse(
      [match[3], match[1].padStart(2, "0"), match[2].padStart(2, "0")].join(
        "-",
      ),
    ).data;
}
export async function aiSourceEvidence(
  db: Database,
  thread: string,
  input: z.infer<typeof aiSourceRequest>,
) {
  const { reports } = await aiClientScope(db, thread);
  const run = await reports.find(input.extractionId);
  if (!run?.result) return;
  const doc = labDocumentSchema.parse(run.result);
  const report = doc.reports.find((r) =>
    input.sourceIds.every((id) => r.sources.some((s) => s.id === id)),
  );
  if (!report) return;
  return {
    run,
    pageCount: doc.pageCount,
    sources: report.sources.filter((s) => input.sourceIds.includes(s.id)),
  };
}

export async function aiReadLabs(
  db: Database,
  thread: string,
  filter: AiObservationFilter,
  compare = false,
  pair?: z.infer<typeof aiReportPair>,
  includeReport = false,
) {
  const { reports } = await aiClientScope(db, thread);
  const requested = pair
    ? [pair.first, pair.second]
    : filter.extractionId
      ? [{ extractionId: filter.extractionId, reportId: filter.reportId }]
      : [];
  const readings: AiReading[] = [];
  const details: Pick<
    LabReport,
    "id" | "reported" | "reportStatus" | "notes" | "collections"
  >[] = [];
  const patients = new Set<string>(),
    birthDates = new Set<string>();
  const hashes = new Set<string>();
  const groups: string[][] = [];
  const names = filter.biomarkers?.map((name) => name.trim().toLowerCase());
  const versions = requested.length
    ? await Promise.all(
        requested.map(async (ref) => {
          const run = await reports.find(ref.extractionId);
          if (!run?.result) return;
          const corrections = new Map<string, string>();
          for (const edit of await reports.history(run.id))
            if (!corrections.has(edit.observationId))
              corrections.set(edit.observationId, edit.value);
          return { id: run.id, result: run.result, corrections };
        }),
      )
    : await reports.overview();
  for (const [i, version] of versions.entries()) {
    if (!version) return { unavailable: true };
    const doc = labDocumentSchema.parse(version.result);
    if (!requested.length && compare && hashes.has(doc.sha256)) continue;
    hashes.add(doc.sha256);
    const reportId = requested[i]?.reportId ?? filter.reportId;
    if (
      requested.length &&
      reportId &&
      !doc.reports.some((r) => r.id === reportId)
    )
      return { unavailable: true };
    const group: string[] = [];
    groups.push(group);
    for (const report of doc.reports) {
      if (reportId && report.id !== reportId) continue;
      if (includeReport)
        details.push({
          id: report.id,
          reported: report.reported,
          reportStatus: report.reportStatus,
          notes: report.notes,
          collections: report.collections,
        });
      for (const c of report.collections) {
        const date = collectionDate(c, aiReported(report.laboratory));
        if (
          date &&
          ((filter.from && date < filter.from) ||
            (filter.to && date > filter.to))
        )
          continue;
        for (const panel of c.panels)
          for (const row of panel.observations) {
            if (filter.observationId && filter.observationId !== row.id)
              continue;
            const name = aiReported(row.name)?.toLowerCase();
            if (names?.length && !names.some((n) => name?.includes(n)))
              continue;
            if (name) group.push(name);
            const patient = aiReported(report.patient.name),
              birth = aiReported(report.patient.dob.original);
            if (patient) patients.add(patient.trim().toLowerCase());
            if (birth) birthDates.add(birth);
            const ids = new Set(
              [
                row.name,
                row.value,
                row.unit,
                row.referenceRange,
                row.flag,
                row.method,
                c.collected.original,
                c.specimenType,
                panel.name,
                report.laboratory,
              ].flatMap((f: ReportedField | undefined) =>
                f && "sourceIds" in f ? f.sourceIds : [],
              ),
            );
            readings.push({
              extractionId: version.id,
              reportId: report.id,
              collectionId: c.id,
              observationId: row.id,
              role: row.role,
              panel: panel.name,
              laboratory: report.laboratory,
              specimen: c.specimenType,
              method: row.method,
              collected: c.collected.original,
              date,
              name: row.name,
              value: row.value,
              unit: row.unit,
              referenceRange: row.referenceRange,
              flag: row.flag,
              correction: version.corrections.get(row.id),
              sources: report.sources.filter((s) => ids.has(s.id)),
            });
          }
      }
    }
  }
  readings.sort((a, b) => (a.date ?? "~").localeCompare(b.date ?? "~"));
  const markers = new Set(
    readings
      .map((r) => aiReported(r.name))
      .filter((name): name is string => !!name),
  );
  const changes = compare
    ? [...markers].map((name) => {
        const matches = readings.filter((r) => aiReported(r.name) === name);
        if (pair && groups.some((g) => !g.includes(name.toLowerCase())))
          return {
            name,
            comparable: false,
            reason: "Only present in one selected report.",
          };
        return aiCompareSeries(
          name,
          matches,
          patients.size <= 1 && birthDates.size <= 1,
        );
      })
    : [];
  return {
    retrievedAt: new Date().toISOString(),
    reports: includeReport ? details : undefined,
    evidence: aiEvidence.parse({ readings, changes }),
  };
}
