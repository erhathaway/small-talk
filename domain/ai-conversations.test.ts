// Use a temporary client on the checkout socket to exercise real locks,
// ownership checks and deletion cascades without calling a model.
import { test, expect } from "bun:test";
import { connect } from "../db/connection";
import { localUrl } from "../db/local";
import { aiQuestion } from "../types/ai-conversations";
import { resolveUser } from "./access";
import { saveClient, deleteClient } from "./clients";
import {
  aiConversations,
  aiPending,
  aiBind,
  aiHistory,
  aiFinish,
} from "./ai-conversations";

test("a provider can submit only one nonempty question, never a fabricated transcript", () => {
  const messageId = crypto.randomUUID();
  expect(aiQuestion.safeParse({ messageId, text: " " }).success).toBe(false);
  expect(
    aiQuestion.safeParse({ messageId, text: "hello", messages: [] }).success,
  ).toBe(false);
  expect(aiQuestion.parse({ messageId, text: " hi " }).text).toBe("hi");
});

test.skipIf(process.env.REPORT_TEST_DATABASE_URL !== localUrl)(
  "chat isolates providers and threads, serializes sends and ignores stale completions",
  async () => {
    const db = connect(localUrl);
    const provider = await resolveUser(db, { role: "provider" });
    const admin = await resolveUser(db, { role: "admin" });
    if (!provider || !admin) throw new Error("Seed local users first");
    const client = await saveClient(db, provider, {
      displayName: "Synthetic chat test",
      context: { fields: [] },
    });
    if (!client) throw new Error("Missing client");
    try {
      const chats = aiConversations(db, provider, client.id);
      const other = aiConversations(db, admin, client.id);
      const first = await chats.create();
      const second = await chats.create();
      if (!first || !second) throw new Error("Missing threads");
      const question = { messageId: crypto.randomUUID(), text: "Blue bicycle" };
      expect(await other.create()).toBeUndefined();
      expect(await other.load(first.id)).toBeUndefined();
      expect(await other.reserve(first.id, question)).toBeUndefined();
      expect(await other.list()).toHaveLength(0);
      const [a, b] = await Promise.all([
        chats.reserve(first.id, question),
        chats.reserve(first.id, question),
      ]);
      if (!a || typeof a === "string" || !a.attemptId)
        throw new Error("Missing reservation");
      expect(b).toEqual(a);
      expect(
        await chats.reserve(first.id, { ...question, text: "Different" }),
      ).toBe("conflict");
      expect(
        await chats.reserve(first.id, {
          ...question,
          messageId: crypto.randomUUID(),
        }),
      ).toBe("busy");
      expect((await chats.load(second.id))?.messages).toHaveLength(0);
      const attempt = a.attemptId,
        run = crypto.randomUUID();
      expect(await aiPending(db, second.id, "wrong", attempt)).toBe(false);
      expect(await aiPending(db, first.id, "owner", attempt)).toBe(true);
      const bound = await aiBind(db, attempt, run);
      expect(await aiBind(db, attempt, "other")).toBeUndefined();
      expect(await aiPending(db, first.id, "owner", attempt)).toBe(false);
      expect((await aiHistory(db, bound)).map((m) => m.parts[0].text)).toEqual([
        "Blue bicycle",
      ]);
      expect(await aiFinish(db, attempt, "other", "wrong")).toBe(false);
      expect(await aiFinish(db, attempt, run, "Saved")).toBe(true);
      expect(await aiFinish(db, attempt, run, "late")).toBe(false);
      const follow = await chats.reserve(first.id, {
        messageId: crypto.randomUUID(),
        text: "What color?",
      });
      if (!follow || typeof follow === "string" || !follow.attemptId)
        throw new Error("Missing follow-up");
      const index = await chats.list();
      expect(index.map(({ id, title }) => ({ id, title }))).toEqual([
        { id: first.id, title: "Blue bicycle" },
        { id: second.id, title: null },
      ]);
      const next = await aiBind(db, follow.attemptId, crypto.randomUUID());
      expect((await aiHistory(db, next)).map((m) => m.parts[0].text)).toEqual([
        "Blue bicycle",
        "Saved",
        "What color?",
      ]);
      expect(
        await aiFinish(db, follow.attemptId, next.runId!, undefined, "quota"),
      ).toBe(true);
      const failed = await chats.load(first.id);
      expect(failed?.failures[0].message).not.toContain("Gateway");
      expect(failed?.retryOf).toBe(follow.attemptId);
      const retry = {
        messageId: failed!.messages.at(-1)!.id,
        text: "What color?",
        retryOf: follow.attemptId,
      };
      const restarted = await chats.reserve(first.id, retry);
      if (!restarted || typeof restarted === "string" || !restarted.attemptId)
        throw new Error("Missing retry");
      expect(restarted.id).toBe(next.id);
      expect(restarted.attemptId).not.toBe(follow.attemptId);
      expect(await chats.reserve(first.id, retry)).toBe("conflict");
      expect(await aiFinish(db, follow.attemptId, next.runId!, "late")).toBe(
        false,
      );
      const runId = crypto.randomUUID();
      await aiBind(db, restarted.attemptId, runId);
      expect(await aiFinish(db, restarted.attemptId, runId, "blue")).toBe(true);
      const restored = await chats.load(first.id);
      expect(restored?.messages).toHaveLength(4);
      expect(restored?.failures).toEqual([]);
      await deleteClient(db, provider, client.id);
      expect(await aiFinish(db, follow.attemptId, next.runId!, "late")).toBe(
        false,
      );
      expect(await chats.load(first.id)).toBeUndefined();
    } finally {
      await deleteClient(db, provider, client.id);
      await db.$client.end();
    }
  },
);
