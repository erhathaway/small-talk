import { redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

// Keep existing bookmarks working without replaying form submissions.
export const GET: RequestHandler = ({ url }) => {
  redirect(308, "/admin/users" + url.search);
};
