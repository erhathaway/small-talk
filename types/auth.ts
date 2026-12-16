import { z } from "zod";
import type { clients } from "../generated/schema";

export const email = z.string().trim().toLowerCase().pipe(z.email());
export const credentials = z.object({
  email,
  password: z.string().min(8).max(128),
});
export const registration = credentials.extend({
  name: z.string().trim().min(1).max(120),
});
// A newly registered user may still be waiting for a provider profile.
// Once active, the only additional permission is administrator access.
export const identity = z
  .object({
    id: z.uuid(),
    provider: z.boolean(),
    admin: z.boolean(),
  })
  .refine(
    (user) => !user.admin || user.provider,
    "Administrators require provider access",
  );
export type Identity = z.infer<typeof identity>;
export type Client = typeof clients.$inferSelect;
export const demoClientId = "5d55420a-4c9e-4a70-a702-b6745b130cef";
export const developmentRole = z.enum(["admin", "provider"]);
export const developmentAccount = developmentRole.default("admin");
export type DevelopmentRole = z.infer<typeof developmentRole>;
