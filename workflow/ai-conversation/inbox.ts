// The endpoint and coordinator use the same typed, thread-specific hook.
import { defineHook } from "workflow";
import { aiEvent } from "../../types/ai-conversations";
export const aiInbox = defineHook({ schema: aiEvent });
export const aiToken = (id: string) => `ai-conversation:${id}`;
