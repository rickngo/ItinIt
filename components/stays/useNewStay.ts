import { useState } from "react";
import { datesOf, defaultGuests, nightInfo, quoteFromPlace } from "@/lib/stays";
import { asId, type ActivityId, addDays, type Stay, newRow, leadPlaceToStay } from "@/lib/model";
import { choosePlaceToStay } from "@/lib/planning";
import { type ActivityDetails, draftDetails } from "../library/activityDetails";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { blankItem } from "../ui/items";
import type { StayPlan } from "./stayPlan";
import { firstOf, sure } from "@/lib/sure";

export function useNewStay(editor: VisitEditor, changed: () => void) {
  const { base: trip, initial, travelerId, stayCandidates } = editor;
  const placesToStay = trip.activities
    .filter((a) => a.kind === "stay")
    .sort((a, b) => a.name.localeCompare(b.name));
  const savedQuote = (id: ActivityId, dates: Pick<Stay, "checkIn" | "checkOut">) =>
    quoteFromPlace(
      placesToStay.find((placeToStay) => placeToStay.id === id),
      dates,
    );
  const [plan, setPlan] = useState<StayPlan>(() => {
    if (editor.stay) return editor.stay.plan;
    const placeToStay = { ...blankItem(null, null, "stay"), title: initial.title };
    const first = stayCandidates?.[0] ?? initial.activityId;
    const checkIn = sure(initial.date);
    const checkOut = initial.endDate ?? addDays(checkIn, 1);
    const stay: Stay = {
      ...newRow(trip, asId(initial.id)),
      options: (stayCandidates ?? [first ?? placeToStay.id]).map((activityId) => {
        const quote = savedQuote(activityId, { checkIn, checkOut });
        return { activityId, ...(quote && { quote }) };
      }),
      primaryActivityId: stayCandidates ? null : (first ?? placeToStay.id),
      checkIn,
      checkOut,
      bookings: [],
    };
    return { stay, added: first ? [] : [placeToStay] };
  });
  const [prefilled, setPrefilled] = useState<Set<string>>(() =>
    editor.stay ? new Set() : new Set(plan.stay.options.filter((o) => o.quote).map((o) => o.activityId)),
  );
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

  function at({ stay }: StayPlan, id: ActivityId, autoQuote: boolean): Stay {
    const move = <T extends { activityId: ActivityId }>(row: T) => ({ ...row, activityId: id });
    return {
      ...stay,
      primaryActivityId: id,
      options: stay.options.map((option) => {
        const quote = autoQuote ? savedQuote(id, stay) : option.quote;
        return { ...option, activityId: id, quote };
      }),
      bookings: stay.bookings.map(move),
    };
  }
  const canAutoQuote = (current: Stay) =>
    current.options.length === 1 &&
    (!firstOf(current.options).quote || prefilled.has(firstOf(current.options).activityId));
  function pick(id: ActivityId) {
    const autoQuote = canAutoQuote(plan.stay);
    if (autoQuote) setPrefilled(savedQuote(id, plan.stay) ? new Set([id]) : new Set());
    update((now) => ({ stay: at(now, id, autoQuote), added: [] }));
  }
  function rename(title: string) {
    const keepUserQuote = !canAutoQuote(plan.stay);
    if (!plan.added.length && !keepUserQuote) setPrefilled(new Set());
    update((now) => {
      const [placeToStay] = now.added;
      if (placeToStay) return { ...now, added: [{ ...placeToStay, title }] };
      const other = { ...blankItem(null, null, "stay"), title };
      return { stay: at(now, other.id, !keepUserQuote), added: [other] };
    });
  }
  function newDetails(id: ActivityId): ActivityDetails | undefined {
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
  function save(next: StayPlan) {
    if (next.stay.travelerIds !== stay.travelerIds) choose(true);
    const comparing = !several && next.stay.options.length > 1;
    const datesChanged = next.stay.checkIn !== plan.stay.checkIn || next.stay.checkOut !== plan.stay.checkOut;
    const nextPrefilled = new Set(prefilled);
    const options = next.stay.options.map((option) => {
      const before = plan.stay.options.find((o) => o.activityId === option.activityId);
      if (!before) {
        const seeded = savedQuote(option.activityId, next.stay);
        if (option.quote && seeded && JSON.stringify(option.quote) === JSON.stringify(seeded))
          nextPrefilled.add(option.activityId);
        return option;
      }
      if (!nextPrefilled.has(option.activityId)) return option;
      if (option.quote !== before.quote) {
        nextPrefilled.delete(option.activityId);
        return option;
      }
      if (datesChanged && next.stay.checkIn < next.stay.checkOut && option.quote)
        return { ...option, quote: { ...option.quote, dates: datesOf(next.stay) } };
      return option;
    });
    setPrefilled(nextPrefilled);
    const updated = { ...next.stay, options };
    update(() => ({ ...next, stay: comparing ? choosePlaceToStay(updated) : updated }));
  }
  return {
    people,
    plan: { ...plan, stay },
    several,
    placesToStay,
    night: nightInfo(trip, sure(initial.date), people[0]),
    save,
    newDetails,
    name: unsaved ? unsaved.title : placesToStay.find((placeToStay) => placeToStay.id === activityId)?.name,
    matches: query
      ? placesToStay.filter((placeToStay) => placeToStay.name.toLowerCase().includes(query))
      : [],
    unclear: called.length > 1,
    pick,
    rename,
    settle: () => {
      if (called.length === 1) pick(firstOf(called).id);
    },
    settled: (): StayPlan => {
      const now = { ...plan, stay };
      return called.length === 1
        ? { stay: at(now, firstOf(called).id, canAutoQuote(now.stay)), added: [] }
        : now;
    },
  };
}
