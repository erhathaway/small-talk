import { defineEnvVars } from "@sveltejs/kit/env";
import { z } from "zod";
const optional = { schema: z.string().optional() };
export const variables = defineEnvVars({
  APP_URL: optional,
  DATABASE_URL: optional,
  NEON_AUTH_BASE_URL: optional,
  DEV_AUTH_BYPASS: optional,
  DEV_AUTH_ROLE: optional,
  VERCEL: optional,
});
