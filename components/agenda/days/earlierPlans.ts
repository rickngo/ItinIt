import { parentOf } from "@/lib/model";
import { dayOfSpan, type Span } from "../agendaLayout";

export type EarlierPlan = { item: Span["item"]; day: string; minute: number };

const continued = ({ legSegment }: Span) => legSegment === "last" || legSegment === "marker";

export function earlierPlans(spans: Span[], opening: number, days?: ReadonlySet<string>) {
  const early = spans
    .filter(({ item, legSegment }) => !parentOf(item) && legSegment !== "middle")
    .map((span) => ({
      item: span.item,
      day: dayOfSpan(span),
      minute: continued(span) ? span.end : span.start,
    }))
    .filter(({ day, minute }) => minute < opening && (!days || days.has(day)))
    .sort((a, b) => a.minute - b.minute);
  return Map.groupBy(early, ({ day }) => day);
}
