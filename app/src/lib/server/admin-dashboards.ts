// Use the owning team's slug so Vercel doesn't pick the viewer's last
// active team. A deployment under a different team can supply its own slug.
export function hostedDashboards() {
  const team =
    process.env.WORKFLOW_DASHBOARD_TEAM_SLUG || "ethans-projects-22d3b674";
  const project = process.env.VERCEL_PROJECT_NAME || "small-talk";
  const environment =
    process.env.VERCEL_ENV === "preview" ? "preview" : "production";
  const vercel = `https://vercel.com/${encodeURIComponent(team)}/${encodeURIComponent(project)}`;
  const neon = process.env.NEON_PROJECT_ID || "morning-grass-00289560";
  return {
    workflows: `${vercel}/workflows?environment=${environment}`,
    storage: `${vercel}/storage`,
    database: `https://console.neon.tech/app/projects/${encodeURIComponent(neon)}`,
  };
}
