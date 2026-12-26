import { formatDate, journeysFor, transportLeg, type Trip } from "@/lib/model";
import { changeNight, saveJourney, saveStay } from "@/lib/planning";
import { stayWord } from "@/lib/accommodation";
import type { StayPlan } from "../../stays/stayPlan";
import { inspectLegs } from "../../transport/inspectLegs";
import { journeyName, type LegDraft } from "../../transport/journeyDraft";
import type { useNotices } from "../header/useNotices";
import type { usePanelFocus } from "../panels/usePanelFocus";
import type { useVisitPanels, VisitEditor } from "../panels/useVisitPanels";
import type { PlannerTab } from "../usePlanner";
import type { TripSaves } from "./useTripSaves";

export function newPlans({
  trip,
  tab,
  travelerId,
  panels,
  panelFocus,
  commitEdit,
  jump,
  report,
  setResult,
}: {
  trip: Trip;
  tab: PlannerTab;
  travelerId: string;
  panels: ReturnType<typeof useVisitPanels>;
  panelFocus: ReturnType<typeof usePanelFocus>;
  commitEdit: TripSaves["commitEdit"];
  jump: (day: string, entry?: string) => void;
  report: ReturnType<typeof useNotices>["report"];
  setResult: (text: string, undoable?: boolean) => void;
}) {
  async function saveNights(editor: VisitEditor, next: Trip, from: string) {
    const stay = next.stays.find((s) => !editor.base.stays.some((old) => old.id === s.id));
    const saved = await commitEdit(next, editor.base, {
      editor,
      afterShown: () => {
        if (tab === "hotel") panelFocus.leaveStay();
        else if (stay) panelFocus.focusNext({ added: stay.id });
        jump(from);
      },
      theirs: () => panels.discard(editor),
    });
    if (!saved) return saved;
    panels.sent(editor);
    setResult("Stay saved · " + formatDate(from));
  }
  const saveNewStay = (editor: VisitEditor, { stay, added }: StayPlan) =>
    saveNights(editor, saveStay(editor.base, stay, added), stay.checkIn);

  async function saveNewJourney(editor: VisitEditor, legs: LegDraft[], adjust: (part: string) => void) {
    const { base } = editor;
    const plans = inspectLegs(base, legs, editor.travelerId).map((check) => check.plan);
    const next = saveJourney(base, undefined, plans);
    const journey = next.journeys.find((j) => !base.journeys.some((old) => old.id === j.id))!;
    const day = legs[0]!.start.date;
    const reveal = () => {
      if (tab === "transport") panelFocus.focusNext({ journey: journey.id });
      if (tab !== "agenda") return;
      const visible = journeysFor(next, travelerId).find((j) => j.id === journey.id);
      const timed = visible?.legs.find((l) => !l.pending);
      if (timed) panelFocus.focusNext({ added: timed.id });
      jump(timed ? transportLeg(next, timed).date : day, timed?.id);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust: ({ id }) => adjust(id),
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return saved;
    panels.sent(editor);
    setResult(journeyName(legs) + " · " + formatDate(day));
  }

  async function skipNight(day: string): Promise<void> {
    const status = "No accommodation needed";
    try {
      const person = trip.travelers.find((t) => t.id === travelerId)?.id;
      const saved = await commitEdit(changeNight(trip, day, person, status, ""), trip, {
        background: true,
        afterShown: () => {
          if (tab === "hotel") panelFocus.leaveStay();
        },
      });
      if (saved) setResult(stayWord(status) + " · " + formatDate(day), true);
    } catch (e) {
      report("change the night of " + formatDate(day), e, () => skipNight(day));
    }
  }
  return { saveNights, saveNewStay, saveNewJourney, skipNight };
}
export type NewPlans = ReturnType<typeof newPlans>;
