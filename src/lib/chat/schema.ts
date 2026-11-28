import { z } from "zod";

import { cleanText } from "@/lib/api/schemas";
import { profileSchema } from "@/lib/profile/schema";

export const MAX_QUESTION_CHARS = 500;
export const MAX_ANSWER_CHARS = 1200;
/** Turns sent for context (user + assistant), newest last; odd so it ends on a question. */
export const MAX_TURNS = 7;

export const chatTurnSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("user"), text: cleanText(MAX_QUESTION_CHARS) }),
  z.object({
    role: z.literal("assistant"),
    text: cleanText(MAX_ANSWER_CHARS),
  }),
]);

/**
 * The browser sends where it is, who lives there and the conversation.
 * Turns must alternate and start and end with the user.
 */
export const chatRequestSchema = z.object({
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  }),
  profile: profileSchema,
  messages: z
    .array(chatTurnSchema)
    .min(1)
    .max(MAX_TURNS)
    .refine(
      (turns) =>
        turns.every(
          (t, i) => t.role === (i % 2 === 0 ? "user" : "assistant"),
        ) && turns[turns.length - 1]?.role === "user",
      { message: "Turns must alternate, starting and ending with a question" },
    ),
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatTurn = z.infer<typeof chatTurnSchema>;

/** What the AI must return. */
export const chatReplySchema = z.object({
  answer: z
    .string()
    .trim()
    .min(2, { error: "answer is too short" })
    .max(MAX_ANSWER_CHARS, {
      error: `answer must be at most ${MAX_ANSWER_CHARS} characters`,
    }),
});

export type ChatAnswer =
  | { source: "ai"; answer: string }
  | {
      source: "fallback";
      reason: "busy" | "not-configured" | "invalid" | "unavailable";
      answer: string;
    };
