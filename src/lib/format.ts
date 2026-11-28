const istFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "28 Nov 2026, 10:00 am IST" */
export function formatIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return `${istFormatter.format(date)} IST`;
}

/** "just now", "45 min ago", "3 h 10 min ago", "2 days ago" */
export function formatAge(minutes: number): string {
  if (minutes < 2) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${m} min ago` : `${h} h ago`;
  }
  return `${Math.floor(minutes / (24 * 60))} days ago`;
}

export function formatConcentration(value: number): string {
  return value >= 10 ? String(Math.round(value)) : value.toFixed(1);
}
