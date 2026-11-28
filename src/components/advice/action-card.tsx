import { useId } from "react";

import { Badge } from "@/components/ui/badge";
import { AREA_LABELS, type ActionItem } from "@/lib/advice/schema";
import { cn } from "@/lib/utils";

const PRIORITY_LABELS = {
  high: "High priority",
  medium: "Medium priority",
  low: "Low priority",
} as const;

export interface ActionCardProps {
  item: ActionItem;
  /** When set, the card is a checklist item with a "Done" checkbox. */
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

export function ActionCard({
  item,
  checked,
  onCheckedChange,
}: ActionCardProps) {
  const id = useId();
  const checkable = onCheckedChange !== undefined;

  return (
    <article
      aria-labelledby={`${id}-title`}
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground",
        checked && "bg-muted/60",
      )}
    >
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">{AREA_LABELS[item.area]}</Badge>
        <Badge variant={item.priority === "high" ? "default" : "outline"}>
          {PRIORITY_LABELS[item.priority]}
        </Badge>
      </div>
      <h4 id={`${id}-title`} className="text-base font-semibold">
        {item.action}
      </h4>
      <dl className="grid gap-1.5 text-sm">
        <div>
          <dt className="inline font-semibold">Why: </dt>
          <dd className="inline">{item.why}</dd>
        </div>
        <div>
          <dt className="inline font-semibold">Impact: </dt>
          <dd className="inline">{item.impact}</dd>
        </div>
      </dl>
      {checkable && (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={checked ?? false}
            onChange={(e) => onCheckedChange(e.target.checked)}
            aria-describedby={`${id}-title`}
          />
          Done
        </label>
      )}
    </article>
  );
}
