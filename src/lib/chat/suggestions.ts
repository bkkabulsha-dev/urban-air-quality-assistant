import type { HouseholdProfile } from "../profile/schema";

/** Three starter questions that fit this household. */
export function suggestedQuestions(p: HouseholdProfile): string[] {
  const picks: string[] = [];
  if (p.children > 0) {
    picks.push(
      p.children === 1
        ? "Can my child play cricket outside at 5 pm?"
        : "Can my children play cricket outside at 5 pm?",
    );
  }
  if (p.seniors > 0 || p.outdoorHabits.includes("morning-exercise")) {
    picks.push("Is it safe to go for a morning walk tomorrow?");
  }
  if (p.commuteMode !== "none") {
    picks.push("Do I need a mask for my commute today?");
  }
  if (p.sensitiveMember) {
    picks.push("What extra care should we take for asthma today?");
  }
  picks.push(
    "What is the AQI now?",
    "Should I open the windows now?",
    "Do indoor plants really clean the air?",
  );
  return [...new Set(picks)].slice(0, 3);
}
