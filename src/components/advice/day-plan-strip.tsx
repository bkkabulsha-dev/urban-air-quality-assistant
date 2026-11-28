import { Moon, Sun, Sunrise } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { DayPart } from "@/lib/advice/facts";
import type { Recommendation } from "@/lib/advice/schema";
import { cn } from "@/lib/utils";

const PARTS = [
  { key: "morning", label: "Morning", Icon: Sunrise },
  { key: "afternoon", label: "Afternoon", Icon: Sun },
  { key: "evening", label: "Evening", Icon: Moon },
] as const;

export interface DayPlanStripProps {
  plan: Recommendation["day_plan"];
  /** Part of the day in India when the advice was written. */
  now: DayPart;
}

/** Morning / afternoon / evening plan (FR-11). Stacks on phones. */
export function DayPlanStrip({ plan, now }: DayPlanStripProps) {
  // Late in the day, the morning plan is for tomorrow (the prompt asks the
  // AI to write it that way too).
  const morningIsTomorrow = now === "evening" || now === "night";

  return (
    <div className="flex flex-col gap-2">
      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Day plan">
        {PARTS.map(({ key, label, Icon }) => {
          const current = key === now;
          return (
            <li
              key={key}
              aria-current={current ? "time" : undefined}
              className={cn(
                "flex flex-col gap-1.5 rounded-xl border p-3",
                current && "border-2 border-primary",
              )}
            >
              <p className="flex items-center gap-2 font-semibold">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  {key === "morning" && morningIsTomorrow
                    ? "Tomorrow morning"
                    : label}
                </span>
                {current && <Badge>Now</Badge>}
              </p>
              <p className="text-sm">{plan[key]}</p>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted-foreground">
        Based on the latest live reading. CPCB does not publish a forecast, so
        check again later in the day.
      </p>
    </div>
  );
}
