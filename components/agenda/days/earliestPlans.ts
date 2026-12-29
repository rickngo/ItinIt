import type { Span } from "../agendaLayout";

export type EarliestPlan = { span: Span; minute: number };

const continued = ({ legSegment }: Span) => legSegment === "last" || legSegment === "marker";

/** The first plan of each day that begins before the calendar's opening hour. A ride from the day before counts by its arrival. */
export function earliestPlans(spans: Span[], opening: number) {
  const earliest = new Map<string, EarliestPlan>();
  for (const span of spans) {
    const minute = continued(span) ? span.end : span.start;
    const known = earliest.get(span.item.date);
    if (span.legSegment !== "middle" && minute < opening && (!known || minute < known.minute))
      earliest.set(span.item.date, { span, minute });
  }
  return earliest;
}
