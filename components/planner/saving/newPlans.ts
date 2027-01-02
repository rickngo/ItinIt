import {
  type TravelerId,
  type LegId,
  formatDate,
  transportFor,
  type Trip,
  agendaItems,
  dayOf,
} from "@/lib/model";
import { changeNights, saveTransport, saveStay } from "@/lib/planning";
import type { StayPlan } from "../../stays/stayPlan";
import { inspectLegs } from "../../transport/inspectLegs";
import { transportName, type LegDraft } from "../../transport/transportDraft";
import type { useVisitPanels, VisitEditor } from "../panels/useVisitPanels";
import type { AfterSaving } from "./afterSaving";
import { firstOf, sure } from "@/lib/sure";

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
}: AfterSaving & { trip: Trip; panels: ReturnType<typeof useVisitPanels> }) {
  async function saveNights(editor: VisitEditor, next: Trip, from: string) {
    const stay = next.stays.find((s) => !editor.base.stays.some((old) => old.id === s.id));
    const saved = await commitEdit(next, editor.base, {
      editor,
      afterShown: () => {
        if (tab === "stay") panelFocus.leaveStay();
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

  async function saveNewTransport(editor: VisitEditor, legs: LegDraft[], adjust: (legId: LegId) => void) {
    const { base } = editor;
    const plans = inspectLegs(base, legs, editor.travelerId).map((check) => check.plan);
    const next = saveTransport(base, undefined, plans);
    const transport = sure(next.transport.find((j) => !base.transport.some((old) => old.id === j.id)));
    const day = firstOf(legs).start.date;
    const reveal = () => {
      if (tab === "transport") panelFocus.focusNext({ transport: transport.id });
      if (tab !== "agenda") return;
      const visible = transportFor(next, travelerId).find((j) => j.id === transport.id);
      const timed = visible?.legs.find((l) => !l.pending);
      if (timed) panelFocus.focusNext({ added: timed.id });
      const placed = agendaItems(next, travelerId).find((row) => row.id === timed?.id);
      jump(placed ? dayOf(placed) : day, placed?.id);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust: (item) => {
        if (item.kind === "leg") adjust(item.id);
      },
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return saved;
    panels.sent(editor);
    const apart = next.separatePlans.length > base.separatePlans.length;
    setResult([transportName(legs), formatDate(day), apart && "Separate plans"].filter(Boolean).join(" · "));
  }

  async function skipNight(day: string, people: TravelerId[]): Promise<void> {
    const status = "No stay needed";
    try {
      const saved = await commitEdit(changeNights(trip, day, people, status), trip, {
        background: true,
        afterShown: () => {
          if (tab === "stay") panelFocus.leaveStay();
        },
      });
      if (saved) setResult(status + " · " + formatDate(day), true);
    } catch (e) {
      report("change the night of " + formatDate(day), e, () => skipNight(day, people));
    }
  }
  return { saveNights, saveNewStay, saveNewTransport, skipNight };
}
export type NewPlans = ReturnType<typeof newPlans>;
