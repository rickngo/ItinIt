import {
  type AgendaItem,
  dateOf,
  dayOf,
  isTimed,
  type StayItem,
  timeMinutes,
  type TimedItem,
} from "@/lib/model";

export function upNext(items: AgendaItem[], now: { day: string; time: string }) {
  const minute = timeMinutes(now.time);
  const today = dateOf(now.day);
  const visits = items
    .filter((item): item is TimedItem => isTimed(item) && dayOf(item) === now.day)
    .sort(
      (a, b) => timeMinutes(a.time) - timeMinutes(b.time) || timeMinutes(b.endTime) - timeMinutes(a.endTime),
    );
  const later = visits.filter((visit) => timeMinutes(visit.time) > minute);
  const current = visits.findLast(
    (visit) => timeMinutes(visit.time) <= minute && timeMinutes(visit.endTime) > minute,
  );
  const tonight = items.find(
    (item): item is StayItem =>
      item.kind === "stay" && !item.comparing && item.date <= today && today < item.endDate,
  );
  return {
    current,
    later,
    tonight,
    wait: later[0] && timeMinutes(later[0].time) - minute,
  };
}
