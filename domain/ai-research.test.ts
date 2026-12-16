// Exercise reservations and failure delivery against the private Postgres
// instance. No web results or model calls are manufactured by this test.
import { test, expect } from "bun:test";
import { connect } from "../db/connection";
import { localUrl } from "../db/local";
import { resolveUser } from "./access";
import { saveClient, deleteClient } from "./clients";
import { aiBind, aiFinish } from "./ai-conversations";
import {
  aiClaimResearchReply,
  aiFinishResearchReply,
} from "./ai-research-replies";
import { aiConversations } from "./ai-conversations";
import {
  aiReserveResearch,
  aiRetryResearch,
  aiClaimResearch,
  aiResearchNotices,
  aiResearchCards,
  aiMarkSeen,
  aiSaveResearch,
  aiAcknowledgeResearch,
  aiResearchRecovery,
} from "./ai-research";

test.skipIf(process.env.REPORT_TEST_DATABASE_URL !== localUrl)(
  "research reservations are bounded and admin diagnostics stay inside the owning client",
  async () => {
    const db = connect(localUrl);
    const admin = await resolveUser(db, { role: "admin" });
    const other = await resolveUser(db, { role: "provider" });
    if (!admin || !other) throw new Error("Seed the checkout database");
    const client = await saveClient(db, admin, {
      displayName: "Research test",
      context: { fields: [] },
    });
    if (!client) throw new Error("Missing test client");
    try {
      const threads = aiConversations(db, admin, client.id);
      const thread = await threads.create();
      if (!thread) throw new Error("Missing thread");
      const reply = await threads.reserve(thread.id, {
        messageId: crypto.randomUUID(),
        text: "Research two landmarks",
      });
      if (!reply || typeof reply === "string" || !reply.attemptId)
        throw new Error("Missing attempt");
      const reserve = (question: string) =>
        aiReserveResearch(db, reply.attemptId!, question);
      const [one, two, repeat] = await Promise.all([
        reserve("Space Needle"),
        reserve("Eiffel Tower"),
        reserve("space   needle"),
      ]);
      if (!one || !two || !repeat) throw new Error("Missing reservations");
      expect(one.id).toBe(repeat.id);
      expect(two.id).not.toBe(one.id);
      expect(await reserve("Third")).toBeUndefined();
      const run = crypto.randomUUID();
      await aiClaimResearch(db, one.id, run);
      expect(await aiClaimResearch(db, one.id, "competing")).toBeUndefined();
      await aiSaveResearch(db, one.id, run, "quota");
      await aiSaveResearch(db, one.id, run, "unknown");
      expect(await aiResearchCards(db, other, client.id, thread.id)).toEqual(
        [],
      );
      expect(
        (await aiResearchNotices(db, other)).some((n) => n.id === one.id),
      ).toBe(false);
      const notices = async () =>
        (await aiResearchNotices(db, admin)).filter((n) => n.id === one.id);
      await aiMarkSeen(db, other, one.id);
      const [notice] = await notices();
      expect(notice.status).toBe("failed");
      expect(notice).not.toHaveProperty("question");
      expect(notice).not.toHaveProperty("failureCode");
      const card = (await threads.load(thread.id))?.research.find(
        (job) => job.id === one.id,
      );
      expect(card?.error).toContain("budget");
      await aiMarkSeen(db, admin, one.id);
      expect(await notices()).toEqual([]);
      const unacknowledged = async () =>
        (await aiResearchRecovery(db, admin)).some((job) => job.id === one.id);
      expect(await unacknowledged()).toBe(true);
      await aiAcknowledgeResearch(db, thread.id, one.id, "failed");
      expect(await unacknowledged()).toBe(false);

      // One failed search can return before the dispatcher has finished.
      const claim = (id: string, run: string) =>
        aiClaimResearchReply(db, thread.id, id, run);
      const progress = crypto.randomUUID();
      expect(await claim(one.id, progress)).toBe("wait");
      const dispatch = crypto.randomUUID();
      await aiBind(db, reply.attemptId, dispatch);
      await aiFinish(db, reply.attemptId, dispatch);
      expect(await claim(one.id, progress)).toMatchObject({ final: false });
      expect(
        await aiRetryResearch(db, thread.id, progress, one.id),
      ).toBeUndefined();
      const second = crypto.randomUUID();
      await aiClaimResearch(db, two.id, second);
      await aiSaveResearch(db, two.id, second, "unavailable");
      let final = crypto.randomUUID();
      expect(await claim(two.id, final)).toBe("wait");
      await aiFinishResearchReply(db, thread.id, progress, {
        text: "Still waiting",
      });
      expect((await threads.load(thread.id))?.messages).toHaveLength(1);
      expect(await claim(two.id, final)).toMatchObject({
        final: true,
        results: [{ status: "failed" }, { status: "failed" }],
      });
      expect(await claim(two.id, crypto.randomUUID())).toBe("wait");
      let failed = two;
      for (let retries = 1; retries <= 3; retries++) {
        expect(
          await aiRetryResearch(db, thread.id, crypto.randomUUID(), failed.id),
        ).toBeUndefined();
        const retry = () => aiRetryResearch(db, thread.id, final, failed.id);
        const [next, duplicate] = await Promise.all([retry(), retry()]);
        if (!next || !duplicate) throw new Error("Missing retry");
        expect(next.id).toBe(duplicate.id);
        expect(next.retryCount).toBe(retries);
        expect(next.question).toBe(two.question);
        expect((await threads.load(thread.id))?.research).toHaveLength(2);
        await aiFinishResearchReply(db, thread.id, final, { text: "" });
        const worker = crypto.randomUUID();
        await aiClaimResearch(db, next.id, worker);
        await aiSaveResearch(db, next.id, worker, "timeout");
        final = crypto.randomUUID();
        failed = next;
        expect(await claim(next.id, final)).toMatchObject({
          final: true,
          results: [
            { status: "failed" },
            { jobId: next.id, failure: { retryable: retries < 3 } },
          ],
        });
      }
      expect(
        await aiRetryResearch(db, thread.id, final, failed.id),
      ).toBeUndefined();
      await aiFinishResearchReply(db, thread.id, final, {
        text: "Neither search returned evidence.",
      });
      await aiFinishResearchReply(db, thread.id, final, { text: "Duplicate" });
      expect(await claim(two.id, crypto.randomUUID())).toBeUndefined();
      const saved = await threads.load(thread.id);
      expect(saved?.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
      expect(saved?.research.some((job) => job.replyPending)).toBe(false);
    } finally {
      await deleteClient(db, admin, client.id);
      await db.$client.end();
    }
  },
);
