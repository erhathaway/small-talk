import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
export const load: PageServerLoad = ({ locals }) => {
  if (!locals.user) redirect(303, "/login");
  if (locals.user.admin) redirect(303, "/admin");
  if (locals.user.provider) redirect(303, "/clients");
  return {};
};
