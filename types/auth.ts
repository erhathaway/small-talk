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
export const identity = z.object({
  id: z.uuid(),
  provider: z.boolean(),
  admin: z.boolean(),
});
export type Identity = z.infer<typeof identity>;
export type Client = typeof clients.$inferSelect;
export const demoClientId = "5d55420a-4c9e-4a70-a702-b6745b130cef";
export const developmentRole = z.enum(["admin", "provider"]);
export type DevelopmentRole = z.infer<typeof developmentRole>;
