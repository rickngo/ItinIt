import { useState } from "react";
import { nightInfo } from "@/lib/stays";
import { type ActivityId, leadPlaceToStay } from "@/lib/model";
import { type ActivityDetails, draftDetails } from "../library/activityDetails";
import type { ChosenPlace } from "../map/chosenPlace";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import {
  changeNewStay,
  fillPlaceToStay,
  enteredStay,
  namedLike,
  type NewStayDraft,
  openNewStay,
  pickPlaceToStay,
  placesToStayIn,
  renamePlaceToStay,
  settleNewStay,
} from "./newStayDraft";
import type { StayPlan } from "./stayPlan";
import { sure } from "@/lib/sure";

export function useNewStay(editor: VisitEditor, changed: () => void) {
  const { base: trip, initial, travelerId } = editor;
  const [draft, setDraft] = useState(() => openNewStay(editor));
  const update = (change: (draft: NewStayDraft) => NewStayDraft) => {
    setDraft(change);
    changed();
  };
  const plan = enteredStay(draft, editor);
  const placesToStay = placesToStayIn(editor);
  const { called, matches } = namedLike(draft, editor);
  const people = trip.travelers.map((t) => t.id).filter((id) => (editor.guests ?? [travelerId]).includes(id));
  const lead = leadPlaceToStay(plan.stay);
  const several = plan.stay.options.length > 1;
  const unsaved = several ? undefined : plan.added[0];

  function newDetails(id: ActivityId): ActivityDetails | undefined {
    const placeToStay = plan.added.find((item) => item.id === id);
    return (
      placeToStay &&
      draftDetails(trip, placeToStay, (revise) =>
        update((now) => ({
          ...now,
          plan: {
            ...now.plan,
            added: now.plan.added.map((item) => (item.id === id ? revise(item) : item)),
          },
        })),
      )
    );
  }
  return {
    people,
    plan,
    several,
    placesToStay,
    night: nightInfo(trip, sure(initial.date), people[0]),
    newDetails,
    name: unsaved ? unsaved.title : placesToStay.find(({ id }) => id === lead)?.name,
    matches,
    unclear: called.length > 1,
    save: (next: StayPlan) => update((now) => changeNewStay(now, editor, next)),
    pick: (id: ActivityId) => update((now) => pickPlaceToStay(now, editor, id)),
    rename: (title: string) => update((now) => renamePlaceToStay(now, title)),
    choose: (place: ChosenPlace) => update((now) => fillPlaceToStay(now, place)),
    settle: () => {
      if (called.length === 1) update((now) => settleNewStay(now, editor));
    },
    settled: () => enteredStay(settleNewStay(draft, editor), editor),
  };
}
