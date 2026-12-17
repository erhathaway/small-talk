// Only typed domain tool results can create a lab card. A later refresh
// replaces an earlier copy of the same reading within this reply.
import { aiEvidence, type AiReading, type AiChange } from "../../types/ai-labs";
import { aiTurnText } from "./tools/execution";
export function aiAnswer(
  steps: readonly {
    text: string;
    toolResults: readonly { toolName: string; output: unknown }[];
  }[],
  background = false,
) {
  const readings = new Map<string, AiReading>(),
    changes = new Map<string, AiChange>();
  const inspected: unknown[] = [];
  let lab = false;
  for (const step of steps)
    for (const tool of step.toolResults) {
      if (
        ![
          "aiGetLabReport",
          "aiGetObservations",
          "aiCompareObservations",
          "aiCompareReports",
          "aiInspectPdf",
          "aiGetSourceEvidence",
        ].includes(tool.toolName)
      )
        continue;
      lab = true;
      if (
        tool.toolName === "aiInspectPdf" &&
        tool.output &&
        typeof tool.output === "object" &&
        "image" in tool.output
      )
        inspected.push(tool.output);
      if (
        !tool.output ||
        typeof tool.output !== "object" ||
        !("evidence" in tool.output)
      )
        continue;
      const evidence = aiEvidence.parse(tool.output.evidence);
      for (const row of evidence.readings)
        readings.set(row.extractionId + ":" + row.observationId, row);
      for (const change of evidence.changes) changes.set(change.name, change);
    }
  const prose = aiTurnText(steps, background);
  if (!lab) return { text: prose };
  // Exact numbers are rendered directly from fields below. Keep prose
  // qualitative even if the model tries to restate the measurements.
  const text = prose
    .split("\n")
    .filter(
      (line) => !/(?:^|[^\p{L}])\d/u.test(line.replace(/https?:\/\/\S+/g, "")),
    )
    .join("\n")
    .trim();
  return {
    text:
      text ||
      (readings.size
        ? "See the reported readings below."
        : "I couldn’t verify a reading from the report."),
    evidence: readings.size
      ? aiEvidence.parse({
          readings: [...readings.values()],
          changes: [...changes.values()],
          inspections: inspected,
        })
      : undefined,
  };
}
