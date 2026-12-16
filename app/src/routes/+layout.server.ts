import type { LayoutServerLoad } from "./$types";
export const load: LayoutServerLoad = ({ locals }) => ({
  signedIn: !!locals.user,
  development: locals.development,
  admin: locals.user?.admin,
  provider: locals.user?.provider,
});
