import { type ChosenPlace, withName, withPlace } from "../map/chosenPlace";
import {
  asId,
  type ActivityId,
  addDays,
  type Stay,
  newRow,
  leadPlaceToStay,
  nameKey,
  sameName,
} from "@/lib/model";
import { choosePlaceToStay } from "@/lib/planning";
import { datesOf, defaultGuests, quoteFromPlace } from "@/lib/stays";
import { firstOf, sure } from "@/lib/sure";
import type { VisitEditor } from "../planner/panels/useVisitPanels";
import { blankItem } from "../ui/items";
import type { StayPlan } from "./stayPlan";

export type NewStayDraft = {
  plan: StayPlan;
  prefilled: ReadonlySet<ActivityId>;
  guestsChosen: boolean;
};

export const placesToStayIn = ({ base }: VisitEditor) =>
  base.activities.filter((a) => a.kind === "stay").sort((a, b) => a.name.localeCompare(b.name));

const savedQuote = (editor: VisitEditor, id: ActivityId, dates: Pick<Stay, "checkIn" | "checkOut">) =>
  quoteFromPlace(
    editor.base.activities.find((a) => a.id === id),
    dates,
  );

export function openNewStay(editor: VisitEditor): NewStayDraft {
  const { base, initial, stayCandidates } = editor;
  if (editor.stay) return { plan: editor.stay.plan, prefilled: new Set(), guestsChosen: false };
  const unsaved = { ...blankItem(null, null, "stay"), title: initial.title };
  const first = stayCandidates?.[0] ?? initial.activityId;
  const checkIn = sure(initial.date);
  const checkOut = initial.endDate ?? addDays(checkIn, 1);
  const options = (stayCandidates ?? [first ?? unsaved.id]).map((activityId) => {
    const quote = savedQuote(editor, activityId, { checkIn, checkOut });
    return { activityId, ...(quote && { quote }) };
  });
  return {
    plan: {
      stay: {
        ...newRow(base, asId(initial.id)),
        options,
        primaryActivityId: stayCandidates ? null : (first ?? unsaved.id),
        checkIn,
        checkOut,
        bookings: [],
      },
      added: first ? [] : [unsaved],
    },
    prefilled: new Set(options.filter((o) => o.quote).map((o) => o.activityId)),
    guestsChosen: false,
  };
}

function guestsOf({ plan, guestsChosen }: NewStayDraft, { base, guests, travelerId }: VisitEditor) {
  const { added, stay } = plan;
  if (guestsChosen) return stay.travelerIds;
  if (guests) return guests;
  if (!stay.checkIn) return;
  const id = leadPlaceToStay(stay);
  const hours = added.find((h) => h.id === id) ?? base.activities.find((a) => a.id === id);
  return defaultGuests(base, travelerId, stay.checkIn, stay.arrival || hours?.policyIn);
}

export function enteredStay(draft: NewStayDraft, editor: VisitEditor): StayPlan {
  const guests = guestsOf(draft, editor);
  const some = guests && guests.length < editor.base.travelers.length;
  return { ...draft.plan, stay: { ...draft.plan.stay, travelerIds: some ? guests : undefined } };
}

const mayPrefill = ({ plan, prefilled }: NewStayDraft) => {
  const option = firstOf(plan.stay.options);
  return plan.stay.options.length === 1 && (!option.quote || prefilled.has(option.activityId));
};

function stayAt(
  stay: Stay,
  id: ActivityId,
  quoted: (option: Stay["options"][number]) => Stay["options"][number]["quote"],
): Stay {
  return {
    ...stay,
    primaryActivityId: id,
    options: stay.options.map((option) => ({ ...option, activityId: id, quote: quoted(option) })),
    bookings: stay.bookings.map((booking) => ({ ...booking, activityId: id })),
  };
}

export function pickPlaceToStay(draft: NewStayDraft, editor: VisitEditor, id: ActivityId): NewStayDraft {
  const { stay } = draft.plan;
  const prefill = mayPrefill(draft);
  const quote = savedQuote(editor, id, stay);
  return {
    ...draft,
    plan: { stay: stayAt(stay, id, (option) => (prefill ? quote : option.quote)), added: [] },
    prefilled: prefill ? new Set(quote && [id]) : draft.prefilled,
  };
}

export function renamePlaceToStay(draft: NewStayDraft, title: string): NewStayDraft {
  const { added, stay } = draft.plan;
  const [unsaved] = added;
  if (unsaved) return { ...draft, plan: { stay, added: [withName(unsaved, title)] } };
  const other = { ...blankItem(null, null, "stay"), title };
  const prefill = mayPrefill(draft);
  return {
    ...draft,
    plan: { stay: stayAt(stay, other.id, (option) => (prefill ? undefined : option.quote)), added: [other] },
    prefilled: prefill ? new Set() : draft.prefilled,
  };
}

export function fillPlaceToStay(draft: NewStayDraft, place: ChosenPlace): NewStayDraft {
  const { plan, ...renamed } = renamePlaceToStay(draft, place.name);
  return { ...renamed, plan: { ...plan, added: plan.added.map((each) => withPlace(each, place)) } };
}

export function changeNewStay(draft: NewStayDraft, editor: VisitEditor, next: StayPlan): NewStayDraft {
  const before = enteredStay(draft, editor).stay;
  const datesChanged = next.stay.checkIn !== before.checkIn || next.stay.checkOut !== before.checkOut;
  const prefilled = new Set(draft.prefilled);
  const options = next.stay.options.map((option) => {
    const { activityId, quote } = option;
    const old = before.options.find((o) => o.activityId === activityId);
    if (!old) {
      const saved = savedQuote(editor, activityId, next.stay);
      if (quote && saved && JSON.stringify(quote) === JSON.stringify(saved)) prefilled.add(activityId);
      return option;
    }
    if (!prefilled.has(activityId)) return option;
    if (quote !== old.quote) {
      prefilled.delete(activityId);
      return option;
    }
    return datesChanged && next.stay.checkIn < next.stay.checkOut && quote
      ? { ...option, quote: { ...quote, dates: datesOf(next.stay) } }
      : option;
  });
  const stay = { ...next.stay, options };
  const comparing = before.options.length === 1 && options.length > 1;
  return {
    plan: { ...next, stay: comparing ? choosePlaceToStay(stay) : stay },
    prefilled,
    guestsChosen: draft.guestsChosen || next.stay.travelerIds !== before.travelerIds,
  };
}

export function namedLike({ plan }: NewStayDraft, editor: VisitEditor) {
  const query = plan.stay.options.length > 1 ? "" : nameKey(plan.added[0]?.title);
  const saved = query ? placesToStayIn(editor) : [];
  return {
    matches: saved.filter((placeToStay) => nameKey(placeToStay.name).includes(query)),
    called: saved.filter((placeToStay) => sameName(placeToStay.name, query)),
  };
}

export function settleNewStay(draft: NewStayDraft, editor: VisitEditor): NewStayDraft {
  const { called } = namedLike(draft, editor);
  return called.length === 1 ? pickPlaceToStay(draft, editor, firstOf(called).id) : draft;
}
