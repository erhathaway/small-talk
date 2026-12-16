import { error } from "@sveltejs/kit";
import { samples } from "../../../../fixtures/labcorp/samples";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => {
  const sample = samples.find(({ id }) => id === "322000");
  if (!sample) error(500, "The sample report is unavailable.");

  // A sample PDF may contain unrelated cases. Only show document metadata here.
  return {
    client: "Maya Chen",
    reports: [
      {
        id: sample.id,
        title: sample.name.replaceAll("-", " "),
        lab: "Labcorp",
      },
    ],
  };
};
