import { clockFields, dateOf, daysBetween, timeMinutes } from "@/lib/model";
import { dayOfSpan, type Span, type SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";

export function cardsEndingTogether({ timed, trip }: AgendaState, span: Span | SeparatePlansSpan) {
  const day = "separatePlans" in span ? span.day : dayOfSpan(span);
  const together = timed.filter(
    (other) => dayOfSpan(other) === day && other.end === span.end && other.item.category !== "transport",
  );
  if ("separatePlans" in span) return { around: 0, inside: together.length > 0 };
  const { id, parentId } = span.item;
  const inParent = together.some(({ item }) => item.id === parentId);
  const inPlans = trip.separatePlans.some(({ time }) => {
    const clock = clockFields(time);
    return timeMinutes(clock.endTime) - daysBetween(clock.date, dateOf(day)) * 1440 === span.end;
  });
  return {
    around: Number(inParent) + Number(inPlans),
    inside: together.some(({ item }) => item.parentId === id),
  };
}
