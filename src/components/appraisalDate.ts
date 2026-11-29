// When an appraisal was made, for the home list: the time for today and yesterday, the date before that (#106).
export function appraisalDate(iso: string, now: Date = new Date(), locale?: string): string {
  const then = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const day = then.toDateString() === now.toDateString() ? "Today" : then.toDateString() === yesterday.toDateString() ? "Yesterday" : null;
  if (day) return `${day}, ${then.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" })}`;
  return then.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
}
