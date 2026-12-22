import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import type { ItemDraft, TimeRange, Trip } from "@/lib/model";
import { optionBooking, type OptionDecision } from "./Options";

type OptionChoices = {
  initial: ItemDraft;
  item: ItemDraft;
  setItem: Dispatch<SetStateAction<ItemDraft>>;
  trip: Trip;
  /** The booking being entered, which stays with its option when another one is picked. */
  ticket?: TimeRange;
  setEditTicket: (editing: boolean) => void;
};

/** Which option of an undecided visit is chosen, which is booked, and what happens to the others. */
export function useOptionChoices({ initial, item, setItem, trip, ticket, setEditTicket }: OptionChoices) {
  const [optionDecision, setOptionDecision] = useState<OptionDecision | null>(null);
  // Switching the booking selector is reversible until the visit is saved.
  const optionDrafts = useRef(new Map<string, NonNullable<ItemDraft["optionBookings"]>[number]>());

  function chooseOption(id: string | null) {
    if (id && item.options && item.options.length > 1) {
      setOptionDecision({ kind: "choose", chosenId: id });
    } else {
      setItem((current) => ({ ...current, primaryOptionId: id }));
    }
  }

  function applyOptionDecision(removeIds: string[], chosenId: string | null, keepNewActivities: boolean) {
    const removed = new Set(removeIds);
    const bookingRemoved = Boolean(item.bookedActivityId && removed.has(item.bookedActivityId));
    const libraryOnly = item.libraryOnlyOptions ?? [];
    const newActivities = keepNewActivities
      ? (item.options ?? []).filter(
          (option) =>
            removed.has(option.id) &&
            option.title.trim() &&
            !trip.activities.some((activity) => activity.id === option.id),
        )
      : [];
    setItem({
      ...item,
      options: item.options?.filter((option) => !removed.has(option.id)),
      primaryOptionId: chosenId && !removed.has(chosenId) ? chosenId : null,
      bookedActivityId: bookingRemoved ? undefined : item.bookedActivityId,
      ticketTime: bookingRemoved ? undefined : item.ticketTime,
      bookingReference: bookingRemoved ? undefined : item.bookingReference,
      optionBookings: item.optionBookings?.filter((booking) => !removed.has(booking.activityId)),
      libraryOnlyOptions: [...libraryOnly, ...newActivities],
    });
    setOptionDecision(null);
  }

  function removeOption(id: string) {
    if (optionBooking(item, id)) {
      setOptionDecision({ kind: "remove", optionId: id });
    } else {
      applyOptionDecision([id], item.primaryOptionId ?? null, false);
    }
  }

  /** Makes another option the booked one, and keeps what was entered for the last. */
  function chooseBooked(bookedActivityId?: string) {
    if (item.bookedActivityId) {
      optionDrafts.current.set(item.bookedActivityId, {
        activityId: item.bookedActivityId,
        reference: item.bookingReference,
        ticketTime: ticket ?? item.ticketTime,
      });
    }
    const restored = bookedActivityId
      ? (optionDrafts.current.get(bookedActivityId) ?? optionBooking(item, bookedActivityId))
      : undefined;
    setEditTicket(false);
    setItem((current) => ({
      ...current,
      bookedActivityId,
      ticketTime: restored?.ticketTime,
      bookingReference: restored?.reference,
      // The selector edits the first booking. Browsing another
      // booked option must not drop that backup on the way back.
      optionBookings: current.optionBookings?.filter(
        (booking) => booking.activityId !== initial.bookedActivityId,
      ),
    }));
  }

  return {
    applyOptionDecision,
    chooseBooked,
    chooseOption,
    optionDecision,
    removeOption,
    setOptionDecision,
  };
}
