import { useState } from "react";
import { defaultGuests, nightInfo } from "@/lib/stays";
import { addDays, type Stay, newRow, leadPlaceToStay } from "@/lib/model";
import { choosePlaceToStay } from "@/lib/planning";
import { type ActivityDetails, draftDetails } from "../library/activityDetails";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { blankItem } from "../ui/items";
import type { StayPlan } from "./stayPlan";

export function useNewStay(editor: VisitEditor, changed: () => void) {
  const { base: trip, initial, travelerId, stayCandidates } = editor;
  const placesToStay = trip.activities
    .filter((a) => a.kind === "stay")
    .sort((a, b) => a.name.localeCompare(b.name));
  const [plan, setPlan] = useState<StayPlan>(() => {
    if (editor.stay) return editor.stay.plan;
    const placeToStay = { ...blankItem(null, null, "stay"), title: initial.title };
    const first = stayCandidates?.[0] ?? initial.activityId;
    const stay: Stay = {
      ...newRow(trip, initial.id),
      options: (stayCandidates ?? [first ?? placeToStay.id]).map((activityId) => ({ activityId })),
      primaryActivityId: stayCandidates ? null : (first ?? placeToStay.id),
      checkIn: initial.date!,
      checkOut: initial.endDate ?? addDays(initial.date!, 1),
      bookings: [],
    };
    return { stay, added: first ? [] : [placeToStay] };
  });
  const [chosen, choose] = useState(false);
  const activityId = leadPlaceToStay(plan.stay);
  const hours = plan.added.find((h) => h.id === activityId) ?? placesToStay.find((h) => h.id === activityId);
  const guests = chosen
    ? plan.stay.travelerIds
    : (editor.guests ??
      (plan.stay.checkIn &&
        defaultGuests(trip, travelerId, plan.stay.checkIn, plan.stay.arrival || hours?.policyIn)));
  const stay = {
    ...plan.stay,
    travelerIds: guests && guests.length < trip.travelers.length ? guests : undefined,
  };
  const update = (change: (plan: StayPlan) => StayPlan) => {
    setPlan(change);
    changed();
  };
  const several = stay.options.length > 1;
  const unsaved = several ? undefined : plan.added[0];
  const query = unsaved?.title.trim().toLowerCase() ?? "";
  const called = query ? placesToStay.filter((placeToStay) => placeToStay.name.toLowerCase() === query) : [];

  function at({ stay }: StayPlan, id: string): Stay {
    const move = <T extends { activityId: string }>(row: T) => ({ ...row, activityId: id });
    return {
      ...stay,
      primaryActivityId: id,
      options: stay.options.map(move),
      bookings: stay.bookings.map(move),
    };
  }
  const pick = (id: string) => update((now) => ({ stay: at(now, id), added: [] }));
  function rename(title: string) {
    update((now) => {
      const [placeToStay] = now.added;
      if (placeToStay) return { ...now, added: [{ ...placeToStay, title }] };
      const other = { ...blankItem(null, null, "stay"), title };
      return { stay: at(now, other.id), added: [other] };
    });
  }
  function newDetails(id: string): ActivityDetails | undefined {
    const placeToStay = plan.added.find((item) => item.id === id);
    return (
      placeToStay &&
      draftDetails(trip, placeToStay, (revise) =>
        update((now) => ({
          ...now,
          added: now.added.map((item) => (item.id === id ? revise(item) : item)),
        })),
      )
    );
  }
  const people = trip.travelers.map((t) => t.id).filter((id) => (editor.guests ?? [travelerId]).includes(id));
  return {
    people,
    plan: { ...plan, stay },
    several,
    placesToStay,
    night: nightInfo(trip, initial.date!, people[0]),
    save: (next: StayPlan) => {
      if (next.stay.travelerIds !== stay.travelerIds) choose(true);
      const comparing = !several && next.stay.options.length > 1;
      update(() => ({ ...next, stay: comparing ? choosePlaceToStay(next.stay) : next.stay }));
    },
    newDetails,
    name: unsaved ? unsaved.title : placesToStay.find((placeToStay) => placeToStay.id === activityId)?.name,
    matches: query
      ? placesToStay.filter((placeToStay) => placeToStay.name.toLowerCase().includes(query))
      : [],
    unclear: called.length > 1,
    pick,
    rename,
    settle: () => {
      if (called.length === 1) pick(called[0]!.id);
    },
    settled: (): StayPlan => {
      const now = { ...plan, stay };
      return called.length === 1 ? { stay: at(now, called[0]!.id), added: [] } : now;
    },
  };
}
