import { Badge } from "@/components/ui/badge";
import { AREA_LABELS, type ActionItem } from "@/lib/advice/schema";

const PRIORITY_LABELS = {
  high: "High priority",
  medium: "Medium priority",
  low: "Low priority",
} as const;

export function ActionCard({ item }: { item: ActionItem }) {
  return (
    <article className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap gap-2">
        <Badge variant="secondary">{AREA_LABELS[item.area]}</Badge>
        <Badge variant={item.priority === "high" ? "default" : "outline"}>
          {PRIORITY_LABELS[item.priority]}
        </Badge>
      </div>
      <h4 className="text-base font-semibold">{item.action}</h4>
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
    </article>
  );
}
