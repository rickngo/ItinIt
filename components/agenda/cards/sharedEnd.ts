import { clockFields, daysBetween, timeMinutes } from "@/lib/model";
import type { Span, SeparatePlansSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";

export function cardsEndingTogether({ timed, trip }: AgendaState, span: Span | SeparatePlansSpan) {
  const day = "separatePlans" in span ? span.day : span.item.date;
  const together = timed.filter(
    ({ item, end }) => item.date === day && end === span.end && item.category !== "transport",
  );
  if ("separatePlans" in span) return { around: 0, inside: together.length > 0 };
  const { id, parentId } = span.item;
  const inParent = together.some(({ item }) => item.id === parentId);
  const inPlans = trip.separatePlans.some(({ time }) => {
    const clock = clockFields(time);
    return timeMinutes(clock.endTime) - daysBetween(clock.date, day) * 1440 === span.end;
  });
  return {
    around: Number(inParent) + Number(inPlans),
    inside: together.some(({ item }) => item.parentId === id),
  };
}
