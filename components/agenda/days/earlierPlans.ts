import { dayOfSpan, type Span } from "../agendaLayout";

export type EarlierPlan = { item: Span["item"]; day: string; minute: number };

const continued = ({ legSegment }: Span) => legSegment === "last" || legSegment === "marker";

/** Each day's plans that begin before the calendar's opening hour. A ride from the day before counts by its arrival. */
export function earlierPlans(spans: Span[], opening: number) {
  const early = spans
    .filter(({ item, legSegment }) => !item.parentId && legSegment !== "middle")
    .map((span) => ({
      item: span.item,
      day: dayOfSpan(span),
      minute: continued(span) ? span.end : span.start,
    }))
    .filter(({ minute }) => minute < opening)
    .sort((a, b) => a.minute - b.minute);
  return Map.groupBy(early, ({ day }) => day);
}
