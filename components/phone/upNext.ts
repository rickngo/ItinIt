import { type AgendaItem, type StayItem, timeMinutes, type VisitItem } from "@/lib/model";

/** What is left of today: the plan under way, the ones still to come, and tonight's stay. */
export function upNext(items: AgendaItem[], now: { day: string; time: string }) {
  const minute = timeMinutes(now.time);
  const visits = items
    .filter((item): item is VisitItem => item.kind === "visit" && item.date === now.day)
    // A parent activity comes before what is inside it.
    .sort(
      (a, b) => timeMinutes(a.time) - timeMinutes(b.time) || timeMinutes(b.endTime) - timeMinutes(a.endTime),
    );
  const later = visits.filter((visit) => timeMinutes(visit.time) > minute);
  // A plan that ends after midnight has an end past 24:00.
  const current = visits.findLast(
    (visit) => timeMinutes(visit.time) <= minute && timeMinutes(visit.endTime) > minute,
  );
  const tonight = items.find(
    (item): item is StayItem =>
      item.kind === "stay" && !item.comparing && item.date <= now.day && now.day < item.endDate,
  );
  return {
    current,
    later,
    tonight,
    /** Minutes until the next plan starts. */
    wait: later[0] && timeMinutes(later[0].time) - minute,
  };
}
