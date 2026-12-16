import { expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { identity, developmentAccount } from "../../../../types/auth";
import { allowDevelopment } from "./development";
import { verifyWebhook } from "./webhook";

test("development identities require explicit opt-in and a direct local connection", () => {
  expect(allowDevelopment("true", undefined, "::1", "localhost")).toBe(true);
  expect(allowDevelopment(undefined, undefined, "::1", "localhost")).toBe(
    false,
  );
  expect(allowDevelopment("true", "1", "::1", "localhost")).toBe(false);
  expect(allowDevelopment("true", undefined, "192.0.2.1", "localhost")).toBe(
    false,
  );
  expect(
    allowDevelopment("true", undefined, "127.0.0.1", "demo.example.com"),
  ).toBe(false);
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
