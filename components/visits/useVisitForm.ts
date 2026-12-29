import { useId, useReducer, useState } from "react";
import { flushSync } from "react-dom";
import { fitsSeparatePlans, type ItemDraft, timeOverlaps, type Trip } from "@/lib/model";
import { clearMarks, markField } from "../ui/fields/markField";
import { message } from "../ui/message";
import {
  changeVisitDraft,
  enteredVisit,
  openVisit,
  readVisit,
  visitBase,
  type VisitStart,
} from "./visitDraft";

export type VisitFormProps = VisitStart & {
  onSave: (item: ItemDraft, base: Trip) => Promise<void> | void;
};

export function useVisitForm(props: VisitFormProps) {
  const { onSave, option } = props;
  const [base] = useState(() => visitBase(props));
  const [reduce] = useState(() => changeVisitDraft(base));
  const [draft, dispatch] = useReducer(reduce, props, openVisit);
  const [error, setError] = useState("");
  const errorId = useId();
  const { initial, travel, trip } = base;
  const occurrence = trip.visits.find((v) => v.id === initial.id)?.time;
  const period = occurrence && trip.separatePlans.find((s) => timeOverlaps(s.time, occurrence));

  async function submit(fields: HTMLFormElement, save = onSave) {
    clearMarks(fields, errorId);
    setError("");
    const visit = enteredVisit(base, draft);
    if ("problem" in visit) {
      flushSync(() => setError(visit.problem));
      markField(fields, visit.field, errorId);
      return;
    }
    try {
      await save(visit, trip);
    } catch (failure) {
      setError(message(failure, "Couldn’t save this visit. Try again."));
    }
  }

  return {
    ...draft,
    ...readVisit(base, draft),
    initial,
    trip,
    option,
    dispatch,
    change: <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]) =>
      dispatch({ type: "item", values: { [key]: value } }),
    entered: () => enteredVisit(base, draft),
    severalZones: travel.changes.length > 0,
    outside: period && !fitsSeparatePlans(period.time, occurrence),
    error,
    errorId,
    submit,
  };
}
export type VisitFormState = ReturnType<typeof useVisitForm>;
