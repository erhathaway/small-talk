import { redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

// Keep existing bookmarks working without replaying form submissions.
export const GET: RequestHandler = ({ url }) => {
  redirect(
    308,
    "/admin/playground" +
      url.pathname.slice("/admin/extractions".length) +
      url.search,
  );
};
