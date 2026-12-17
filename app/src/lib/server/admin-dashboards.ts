// Only dashboard identifiers belong in the links returned to an admin.
// Credentials and database connection strings stay on the server.
export function hostedDashboards(env = process.env) {
  const team = env.WORKFLOW_DASHBOARD_TEAM_SLUG || "ethans-projects-22d3b674";
  const project = env.VERCEL_PROJECT_NAME || "small-talk";
  const environment = env.VERCEL_ENV === "preview" ? "preview" : "production";
  const vercel = `https://vercel.com/${encodeURIComponent(team)}`;
  const neon = env.NEON_PROJECT_ID || "morning-grass-00289560";

  // A Blob store belongs to a team and may serve several projects. Token-only
  // connections do not supply BLOB_STORE_ID. Never derive it from the token.
  const store =
    env.BLOB_DASHBOARD_STORE_ID ||
    env.BLOB_STORE_ID ||
    "store_Qm6eGe6AvGrUCvjJ";
  return {
    workflows: `${vercel}/${encodeURIComponent(project)}/workflows?environment=${environment}`,
    storage: `${vercel}/~/stores/blob/${encodeURIComponent(store)}`,
    database: `https://console.neon.tech/app/projects/${encodeURIComponent(neon)}`,
  };
}
