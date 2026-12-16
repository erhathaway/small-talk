// Simulate an unavailable audit table after Auth commits a change.
import { test, expect } from "bun:test";
import {
  directoryRejected,
  finishDirectoryChange,
} from "./finish-directory-change";

test("audit unavailability never prevents private file cleanup", async () => {
  let cleaned = false;
  const logged = await finishDirectoryChange(
    { sessionsRevoked: false, removing: true },
    async () => false,
    async () => {
      throw Error("offline");
    },
    async () => {
      cleaned = true;
    },
  );
  expect(cleaned).toBe(true);
  expect(logged.audited).toBe(false);
});

test("one failed audit does not suppress the other operation", async () => {
  const calls: string[] = [];
  const logged = await finishDirectoryChange(
    { password: "password", sessionsRevoked: true, removing: false },
    async () => true,
    async (operation) => {
      calls.push(operation);
      if (operation === "password") throw Error("offline");
    },
    async () => {
      throw Error("unexpected cleanup");
    },
  );
  expect(calls).toEqual(["password", "sessions"]);
  expect(logged.audited).toBe(false);
});

test("a failed cleanup waits for the deletion audit", async () => {
  let recorded = false;
  const result = await finishDirectoryChange(
    { sessionsRevoked: false, removing: true },
    async () => false,
    async () => {
      await Bun.sleep(10);
      recorded = true;
    },
    async () => {
      throw Error("storage offline");
    },
  );
  expect(result).toEqual({
    deletion: "absent",
    cleanupFailed: true,
    audited: true,
  });
  expect(recorded).toBe(true);
});

test("an unavailable directory read still audits uncertainty and drains queued files", async () => {
  const events: string[] = [];
  const result = await finishDirectoryChange(
    { removing: true, sessionsRevoked: false },
    async () => {
      throw Error("offline");
    },
    async (op) => {
      events.push(op);
    },
    async () => {
      events.push("cleanup");
    },
  );
  expect(result.deletion).toBe("unknown");
  expect(events.sort()).toEqual(["cleanup", "delete_unconfirmed"]);
});

test("never report deletion while the identity remains", async () => {
  const unexpected = async () => {
    throw Error("unexpected follow-up");
  };
  const result = await finishDirectoryChange(
    { removing: true, sessionsRevoked: false },
    async () => true,
    unexpected,
    unexpected,
  );
  expect(result).toEqual({
    deletion: "present",
    audited: true,
    cleanupFailed: false,
  });
});

test("a database outage cannot turn an unknown deletion into a success", async () => {
  const offline = async () => {
    throw Error("database unavailable");
  };
  const result = await finishDirectoryChange(
    { removing: true, sessionsRevoked: false },
    offline,
    offline,
    offline,
  );
  expect(result).toEqual({
    deletion: "unknown",
    cleanupFailed: true,
    audited: false,
  });
});

test("only an uncertain sign-out needs an unconfirmed audit event", async () => {
  for (const sessionsDeclined of [false, true]) {
    const events: string[] = [];
    await finishDirectoryChange(
      { removing: false, sessionsRevoked: false, sessionsDeclined },
      async () => true,
      async (op) => {
        events.push(op);
      },
      async () => {
        events.push("unexpected cleanup");
      },
    );
    expect(events).toEqual(sessionsDeclined ? [] : ["sessions_unconfirmed"]);
  }
});

test("only definitive directory rejections permit rolling back an approval", () => {
  for (const status of [408, 500, 502, 504])
    expect(directoryRejected(status)).toBe(false);
  for (const status of [400, 403, 409])
    expect(directoryRejected(status)).toBe(true);
});
