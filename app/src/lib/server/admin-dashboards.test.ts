// A project URL can be valid for Workflows while returning a 404 for Storage.
import { expect, test } from "bun:test";
import { hostedDashboards } from "./admin-dashboards";

test("Storage opens the production store listed by Vercel CLI", () => {
  expect(hostedDashboards({}).storage).toBe(
    "https://vercel.com/ethans-projects-22d3b674/~/stores/blob/store_Qm6eGe6AvGrUCvjJ",
  );
});

test("Storage follows the team and store while Workflows follows the project", () => {
  const env = {
    WORKFLOW_DASHBOARD_TEAM_SLUG: "demo",
    VERCEL_PROJECT_NAME: "review",
    BLOB_STORE_ID: "store_example",
    BLOB_READ_WRITE_TOKEN: "secret-placeholder",
  };
  const links = hostedDashboards(env);
  expect(links.storage).toBe(
    "https://vercel.com/demo/~/stores/blob/store_example",
  );
  expect(links.workflows).toBe(
    "https://vercel.com/demo/review/workflows?environment=production",
  );
  expect(
    hostedDashboards({ ...env, BLOB_DASHBOARD_STORE_ID: "store_other" })
      .storage,
  ).toBe("https://vercel.com/demo/~/stores/blob/store_other");
  expect(JSON.stringify(links)).not.toContain(env.BLOB_READ_WRITE_TOKEN);
});
