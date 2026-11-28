import { Ban, CircleCheck, TriangleAlert } from "lucide-react";

import {
  VERDICT_LABELS,
  type Verdict,
  type VerdictItem,
} from "@/lib/advice/schema";
import { cn } from "@/lib/utils";

// Text and border colours meet WCAG AA on their light / dark backgrounds.
const STYLES: Record<Verdict, string> = {
  go: "border-green-700 bg-green-50 text-green-950 dark:border-green-500 dark:bg-green-950 dark:text-green-50",
  limit:
    "border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-950 dark:text-amber-50",
  avoid:
    "border-red-700 bg-red-50 text-red-950 dark:border-red-400 dark:bg-red-950 dark:text-red-50",
};

const ICONS = { go: CircleCheck, limit: TriangleAlert, avoid: Ban } as const;

export function VerdictChips({ verdicts }: { verdicts: VerdictItem[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2" aria-label="Who can go out today">
      {verdicts.map((v, i) => {
        const Icon = ICONS[v.verdict];
        return (
          <li
            key={`${v.group}-${i}`}
            className={cn(
              "flex flex-col gap-1 rounded-xl border-2 p-3",
              STYLES[v.verdict],
            )}
          >
            <p className="flex items-center gap-2 font-semibold">
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span>
                {v.group} · {v.activity}:{" "}
                <span className="tracking-wide uppercase">
                  {VERDICT_LABELS[v.verdict]}
                </span>
              </span>
            </p>
            <p className="text-sm">{v.advice}</p>
          </li>
        );
      })}
    </ul>
  );
}
