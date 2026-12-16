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
export const providerRole = z.enum(["admin", "provider"]);
export const developmentRole = providerRole;
export const developmentAccount = developmentRole.default("admin");
export type DevelopmentRole = z.infer<typeof developmentRole>;

// The requested role belongs to Small Talk. Never pass it through as a
// Neon Auth role, which would grant control over the identity directory.
export const onboarding = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("invite"),
    email,
    role: providerRole,
    convert: z.uuid().optional(),
  }),
  credentials.extend({
    mode: z.literal("create"),
    role: providerRole,
    convert: z.uuid().optional(),
  }),
]);
export type Onboarding = z.infer<typeof onboarding>;
export const pendingRequest = z.object({
  email,
  requestId: z.uuid(),
  createdByAdmin: z.boolean(),
});
export const verifiedGrant = z.object({
  requestId: z.uuid(),
  email,
  id: z.uuid(),
  verified: z.literal("yes"),
  role: providerRole,
});
// Recovery creates provider access only. A separate promotion is required for admin.
export const verifiedRecovery = verifiedGrant.omit({
  requestId: true,
  role: true,
});
export const localSeedEmails = [
  "admin@example.invalid",
  "provider@example.invalid",
];
export const createdIdentity = z.object({
  user: z.object({ id: z.uuid(), email }),
});

const target = z.object({ id: z.uuid(), email });
export const userAction = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("revoke"), email, requestId: z.uuid() }),
  target.extend({ mode: z.enum(["promote", "demote", "sessions"]) }),
  target.extend({
    mode: z.literal("password"),
    password: credentials.shape.password,
  }),
  target.extend({ mode: z.literal("delete"), confirm: z.literal("DELETE") }),
]);
export type UserAction = z.infer<typeof userAction>;
