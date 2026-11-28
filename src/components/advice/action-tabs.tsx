"use client";

import { Bus, Footprints, House } from "lucide-react";
import { useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ACTION_AREAS,
  AREA_LABELS,
  type ActionArea,
  type ActionItem,
} from "@/lib/advice/schema";

import { ActionCard } from "./action-card";

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

const ICONS = { routine: Footprints, indoor: House, sustainable: Bus } as const;

const INTROS: Record<ActionArea, string> = {
  routine: "When to go out, exercise and travel today.",
  indoor: "Your indoor air checklist for today. Tick items as you do them.",
  sustainable: "Cleaner ways to get around that also cut the city's smog.",
};

/** Action cards in three tabs: Routine, Indoor, Sustainable (FR-09, FR-10). */
export function ActionTabs({ actions }: { actions: ActionItem[] }) {
  // Ticks on the indoor checklist; this component is re-mounted (keyed by
  // the advice) whenever new advice arrives, which clears them.
  const [done, setDone] = useState<Set<number>>(() => new Set());

  const byArea = (area: ActionArea) =>
    actions
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item.area === area)
      .sort(
        (a, b) =>
          PRIORITY_ORDER[a.item.priority] - PRIORITY_ORDER[b.item.priority],
      );

  const toggle = (index: number, checked: boolean) =>
    setDone((prev) => {
      const next = new Set(prev);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });

  return (
    <Tabs defaultValue="routine" className="gap-3">
      <TabsList
        aria-label="Advice by area"
        className="w-full group-data-horizontal/tabs:h-11"
      >
        {ACTION_AREAS.map((area) => {
          const Icon = ICONS[area];
          return (
            <TabsTrigger key={area} value={area} className="px-2 text-sm">
              <Icon aria-hidden="true" />
              <span>{AREA_LABELS[area]}</span>
              <span className="text-xs text-muted-foreground">
                <span className="sr-only">, </span>({byArea(area).length})
                <span className="sr-only"> cards</span>
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>

      {ACTION_AREAS.map((area) => {
        const items = byArea(area);
        const indoor = area === "indoor";
        return (
          <TabsContent key={area} value={area} className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {INTROS[area]}
              {indoor && items.length > 0 && (
                <span aria-live="polite">
                  {" "}
                  {items.filter(({ index }) => done.has(index)).length} of{" "}
                  {items.length} done.
                </span>
              )}
            </p>
            <ul
              className="flex flex-col gap-3"
              aria-label={`${AREA_LABELS[area]} actions`}
            >
              {items.map(({ item, index }) => (
                <li key={index}>
                  <ActionCard
                    item={item}
                    checked={indoor ? done.has(index) : undefined}
                    onCheckedChange={
                      indoor ? (c) => toggle(index, c) : undefined
                    }
                  />
                </li>
              ))}
            </ul>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
