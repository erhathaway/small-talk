import { expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  identity,
  developmentAccount,
  onboarding,
  registration,
  verifiedGrant,
} from "../../../../types/auth";
import { allowDevelopment } from "./development";
import { verifyWebhook } from "./webhook";

test("both development modes require a direct local connection", () => {
  expect(allowDevelopment(undefined, "::1", "localhost")).toBe(true);
  expect(allowDevelopment("1", "::1", "localhost")).toBe(false);
  expect(allowDevelopment(undefined, "192.0.2.1", "localhost")).toBe(false);
  expect(allowDevelopment(undefined, "127.0.0.1", "demo.example.com")).toBe(
    false,
  );
});

test("admin adds provider permissions and is the local bypass default", () => {
  const id = crypto.randomUUID();
  expect(developmentAccount.parse(undefined)).toBe("admin");
  expect(developmentAccount.parse("provider")).toBe("provider");
  expect(developmentAccount.safeParse("unknown").success).toBe(false);
  expect(identity.safeParse({ id, admin: true, provider: false }).success).toBe(
    false,
  );
  for (const admin of [true, false])
    expect(identity.safeParse({ id, admin, provider: true }).success).toBe(
      true,
    );
});

test("Neon signatures bind the raw event and timestamp", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const jwk = publicKey.export({ format: "jwk" });
  const load = Object.assign(
    async () => Response.json({ keys: [{ ...jwk, kid: "test" }] }),
    { preconnect: fetch.preconnect },
  );
  const url = "https://example.invalid/auth";
  const body = JSON.stringify({
    event_type: "user.before_create",
    event_data: { auth_provider: "credential" },
    user: { email: "Example@example.com" },
  });
  const header = Buffer.from('{"alg":"EdDSA"}').toString("base64url");
  function delivery(time: number, signed = body, content = signed) {
    const encoded = Buffer.from(
      time + "." + Buffer.from(signed).toString("base64url"),
    ).toString("base64url");
    const signature = sign(
      null,
      Buffer.from(header + "." + encoded),
      privateKey,
    ).toString("base64url");
    return new Request(url, {
      method: "POST",
      headers: {
        "neon-better-auth-signature": header + ".." + signature,
        "neon-better-auth-signature-kid": "test",
        "neon-better-auth-timestamp": String(time),
      },
      body: content,
    });
  }
  expect(
    (await verifyWebhook(delivery(Date.now()), url, load))?.user.email,
  ).toBe("example@example.com");
  expect(
    await verifyWebhook(delivery(Date.now(), body, body + " "), url, load),
  ).toBeNull();
  expect(
    await verifyWebhook(delivery(Date.now() - 310000), url, load),
  ).toBeNull();
  expect(
    await verifyWebhook(
      delivery(Date.now(), body.replace("credential", "google")),
      url,
      load,
    ),
  ).toBeNull();
  // A directory request marker must survive validation of the signed body.
  const agent = "SmallTalk/" + crypto.randomUUID();
  const direct = JSON.stringify({
    ...JSON.parse(body),
    event_data: { auth_provider: "credential", user_agent: agent },
  });
  expect(
    (await verifyWebhook(delivery(Date.now(), direct), url, load))?.event_data
      .user_agent,
  ).toBe(agent);
  const created = JSON.stringify({
    event_type: "user.created",
    event_data: { auth_provider: "credential" },
    user: { email: "demo@example.com", id: crypto.randomUUID() },
  });
  expect(
    (await verifyWebhook(delivery(Date.now(), created), url, load))?.event_type,
  ).toBe("user.created");
  expect(
    await verifyWebhook(
      delivery(Date.now(), created.replace("credential", "google")),
      url,
      load,
    ),
  ).toBeNull();
  expect(await verifyWebhook(new Request(url), url, load)).toBeNull();
});

test("only admin onboarding can request permissions, registration strips them", () => {
  const input = {
    email: " Guest@example.invalid ",
    name: "Guest",
    password: "example-password",
    role: "admin",
    mode: "invite",
  };
  expect(registration.parse(input)).toEqual({
    name: "Guest",
    email: "guest@example.invalid",
    password: input.password,
  });
  expect(onboarding.parse(input)).toEqual({
    mode: "invite",
    email: "guest@example.invalid",
    role: "admin",
  });
  expect(onboarding.safeParse({ ...input, role: "owner" }).success).toBe(false);
  expect(
    onboarding.safeParse({ ...input, mode: "create", password: "short" })
      .success,
  ).toBe(false);
});
test("access confirmation requires the account ID, selected permissions and explicit verification", () => {
  const grant = {
    requestId: crypto.randomUUID(),
    email: "guest@example.invalid",
    id: crypto.randomUUID(),
    role: "admin",
  };
  expect(verifiedGrant.safeParse(grant).success).toBe(false);
  expect(verifiedGrant.safeParse({ ...grant, verified: "yes" }).success).toBe(
    true,
  );
});
