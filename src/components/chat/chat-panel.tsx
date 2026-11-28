"use client";

import { MessageCircle, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchChat, type ChatSuccess } from "@/lib/api/client";
import { categoryByKey } from "@/lib/aqi/naqi";
import type { ResolvedLocation } from "@/lib/aqi/types";
import {
  MAX_QUESTION_CHARS,
  MAX_TURNS,
  type ChatTurn,
} from "@/lib/chat/schema";
import { suggestedQuestions } from "@/lib/chat/suggestions";
import { formatIst } from "@/lib/format";
import type { HouseholdProfile } from "@/lib/profile/schema";
import { cn } from "@/lib/utils";

interface Exchange {
  question: string;
  reply?: { text: string; fallback: boolean; basedOn: ChatSuccess["basedOn"] };
  error?: string;
}

export interface ChatPanelProps {
  location: ResolvedLocation | null;
  profile: HouseholdProfile | null;
}

/**
 * "Ask the assistant" (FR-12). Re-mount it (with a key) when the place or
 * household changes so an old conversation never mixes with new data.
 */
export function ChatPanel({ location, profile }: ChatPanelProps) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const ready = location !== null && profile !== null;

  async function ask(question: string) {
    const text = question.trim();
    if (!ready || pending || text.length < 2) return;

    // Earlier answered exchanges, newest last, then the new question.
    const history: ChatTurn[] = exchanges
      .filter((e) => e.reply && !e.reply.fallback)
      .slice(-Math.floor((MAX_TURNS - 1) / 2))
      .flatMap((e) => [
        { role: "user" as const, text: e.question },
        { role: "assistant" as const, text: e.reply!.text },
      ]);
    const messages: ChatTurn[] = [...history, { role: "user", text }];

    setExchanges((prev) => [...prev, { question: text }]);
    setDraft("");
    setPending(true);
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;

    try {
      const outcome = await fetchChat(location, profile, messages, ac.signal);
      setExchanges((prev) => {
        const next = [...prev];
        const last = { ...next[next.length - 1] };
        if (outcome.status === "ok") {
          last.reply = {
            text: outcome.answer.answer,
            fallback: outcome.answer.source !== "ai",
            basedOn: outcome.basedOn,
          };
        } else {
          last.error = outcome.message;
        }
        next[next.length - 1] = last;
        return next;
      });
    } catch {
      return; // aborted because the panel closed
    } finally {
      if (controller.current === ac) setPending(false);
    }
    inputRef.current?.focus();
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft);
  }

  const suggestions = profile ? suggestedQuestions(profile) : [];

  return (
    <section aria-labelledby="chat-heading" className="flex flex-col gap-3">
      <h2
        id="chat-heading"
        className="flex items-center gap-2 text-lg font-semibold"
      >
        <MessageCircle className="size-5" aria-hidden="true" />
        Ask the assistant
      </h2>

      {!ready ? (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Load a live reading and a household profile above to ask questions.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Answers use the same live reading and household profile as the
            advice above.
          </p>

          <div className="flex flex-col gap-2">
            <p id="suggest-label" className="text-sm font-medium">
              Try asking:
            </p>
            <ul
              aria-labelledby="suggest-label"
              className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
            >
              {suggestions.map((q) => (
                <li key={q}>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-auto min-h-11 w-full justify-start px-3 py-2 text-left whitespace-normal sm:w-auto"
                    disabled={pending}
                    onClick={() => void ask(q)}
                  >
                    {q}
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          {exchanges.length > 0 && (
            <div role="log" aria-live="polite" aria-label="Conversation">
              <ol className="flex flex-col gap-3">
                {exchanges.map((e, i) => (
                  <li key={i} className="flex flex-col gap-2">
                    <p className="self-end rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground sm:max-w-[80%]">
                      <span className="sr-only">You asked: </span>
                      {e.question}
                    </p>
                    {e.reply && (
                      <div
                        className={cn(
                          "flex flex-col gap-1.5 rounded-2xl rounded-bl-sm border px-3 py-2 text-sm sm:max-w-[85%]",
                          e.reply.fallback ? "bg-muted" : "bg-card",
                        )}
                      >
                        <p className="whitespace-pre-line">
                          <span className="sr-only">Assistant: </span>
                          {e.reply.text}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Live reading: AQI {e.reply.basedOn.aqi} (
                          {categoryByKey(e.reply.basedOn.category).label}) at{" "}
                          {e.reply.basedOn.station},{" "}
                          {formatIst(e.reply.basedOn.updatedAt)} ·{" "}
                          {e.reply.basedOn.source}
                        </p>
                      </div>
                    )}
                    {e.error && (
                      <p className="rounded-2xl border border-destructive px-3 py-2 text-sm text-destructive">
                        {e.error}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div role="status" aria-live="polite" className="text-sm">
            {pending && (
              <span className="text-muted-foreground">Thinking…</span>
            )}
          </div>

          <form onSubmit={onSubmit} className="flex flex-col gap-2">
            <Label htmlFor="chat-question">Your question</Label>
            <div className="flex gap-2">
              <Input
                id="chat-question"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={MAX_QUESTION_CHARS}
                placeholder="e.g. Is it OK to dry clothes outside today?"
                autoComplete="off"
                aria-describedby="chat-note"
                className="h-11"
              />
              <Button
                type="submit"
                className="h-11 px-4"
                disabled={pending || draft.trim().length < 2}
              >
                <Send aria-hidden="true" />
                Send
              </Button>
            </div>
          </form>
        </>
      )}

      <p id="chat-note" className="text-xs text-muted-foreground">
        Not medical advice. For breathlessness, chest pain or a persistent
        cough, see a doctor. In an emergency, call 112.
      </p>
    </section>
  );
}
