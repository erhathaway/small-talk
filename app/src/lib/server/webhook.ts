import { createPublicKey, verify } from "node:crypto";
import { z } from "zod";
import { email } from "../../../../types/auth";

const credential = z.object({
  auth_provider: z.literal("credential"),
  user_agent: z.string().nullish(),
});
const payload = z.discriminatedUnion("event_type", [
  z.object({
    event_type: z.literal("user.before_create"),
    event_data: credential,
    user: z.object({ email }),
  }),
  z.object({
    event_type: z.literal("user.created"),
    event_data: credential,
    user: z.object({ email, id: z.uuid() }),
  }),
]);
const keys = z.object({
  keys: z.array(z.looseObject({ kid: z.string(), crv: z.string() })),
});

export async function verifyWebhook(
  request: Request,
  base: string,
  load: typeof fetch = fetch,
) {
  const signature = request.headers.get("neon-better-auth-signature");
  const kid = request.headers.get("neon-better-auth-signature-kid");
  const time = request.headers.get("neon-better-auth-timestamp");
  if (
    !signature ||
    !kid ||
    !time ||
    !/^\d{13}$/.test(time) ||
    Math.abs(Date.now() - Number(time)) > 300000
  )
    return null;
  const match = /^([\w-]+)\.\.([\w-]+)$/.exec(signature);
  if (!match) return null;
  const response = await load(base + "/.well-known/jwks.json", {
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error("Neon signing keys unavailable");
  const key = keys
    .parse(await response.json())
    .keys.find((k) => k.kid === kid && k.crv === "Ed25519");
  if (!key) return null;
  const body = Buffer.from(await request.arrayBuffer());
  // Neon signs a detached JWS over the timestamp and base64url-encoded raw bytes.
  const content = Buffer.from(time + "." + body.toString("base64url")).toString(
    "base64url",
  );
  if (
    !verify(
      null,
      Buffer.from(match[1] + "." + content),
      createPublicKey({ key, format: "jwk" }),
      Buffer.from(match[2], "base64url"),
    )
  )
    return null;
  // The managed service can also send social signups for approved addresses.
  return payload.safeParse(JSON.parse(body.toString())).data ?? null;
}
