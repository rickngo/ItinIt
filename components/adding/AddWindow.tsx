"use client";

import { use, useState } from "react";
import { CircleDot, MapPinPlus } from "lucide-react";
import {
  type ActivityId,
  type VisitId,
  type AgendaItem,
  clockLabel,
  type ItemDraft,
  minuteTime,
  dayOf,
  zoneToKeep,
  calendarDays,
  travelClock,
  dayIn,
} from "@/lib/model";
import { suggestedType } from "@/lib/suggestedType";
import { blankItem } from "../ui/items";
import { useTyping } from "../ui/windows/typing";
import { useVisitForm } from "../visits/useVisitForm";
import { noPlace } from "../map/chosenPlace";
import { type Adding, AddingTo } from "./adding";
import { ChooseSaved } from "./ChooseSaved";
import { BackToSaved, NameField } from "./NameField";
import { NewActivityFields } from "./NewActivityFields";
import { choiceGroups, plannedActivities, regionsNear, savedToPlan } from "./savedChoices";
import { useAddWindow } from "./useAddWindow";
import { dayName } from "../ui/dayName";
import { WindowForm } from "./WindowForm";
import { sure } from "@/lib/sure";

type AddWindowProps = {
  day?: string;
  minute?: number;
  parentId?: VisitId;
  near?: (AgendaItem | undefined)[];
  startNaming?: boolean;
  anchor: string;
  onClose: () => void;
};

export function AddWindow(props: AddWindowProps) {
  const adding = use(AddingTo);
  return adding && <OpenAddWindow {...props} adding={adding} />;
}

function OpenAddWindow({
  adding,
  day,
  minute,
  parentId,
  near = [],
  startNaming = false,
  anchor,
  onClose,
}: AddWindowProps & { adding: Adding }) {
  const { trip } = adding;
  const time = minute === undefined ? undefined : minuteTime(minute);
  const state = useAddWindow(onClose);
  const { finish } = state;
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const saved = savedToPlan(trip);
  const canChoose = !!day && saved.length > 0;
  const [choosing, setChoosing] = useState(canChoose && !startNaming);
  const [nameMissing, setNameMissing] = useState(false);
  const [initial] = useState<ItemDraft>(() => ({
    ...blankItem(day ?? null, time ?? null, "activity"),
    endTime: null,
    parentId,
  }));
  const name = title.trim();
  const search = query.trim();
  const form = useVisitForm({
    initial,
    trip,
    isNew: true,
    travelerId: adding.travelerId,
    onSave: (draft, base) => finish(() => adding.save(named(draft), base)),
  });
  useTyping(!!name || form.dirty);

  const planned = plannedActivities(trip);
  const groups = choosing
    ? choiceGroups(
        trip,
        saved,
        search,
        regionsNear([...near, ...adding.items.filter((item) => dayOf(item) === day)]),
        planned,
      )
    : [];
  const { category, subcategory = "" } = form.item;
  const type =
    form.item.typed && (category === "activity" || category === "food")
      ? { category, subcategory }
      : suggestedType(name);
  const named = (draft: ItemDraft): ItemDraft => ({ ...draft, ...type, typed: true, title: name });

  function when() {
    const draft = form.entered();
    if ("problem" in draft) return [sure(day), time] as const;
    const zone = zoneToKeep(
      calendarDays(travelClock(trip, adding.travelerId), trip),
      sure(draft.date),
      draft.agendaZone,
    );
    return [dayIn(sure(draft.date), zone), draft.time ?? undefined] as const;
  }
  function startNew() {
    if (!name) setTitle(search);
    setChoosing(false);
  }
  function leave() {
    if (!form.dirty && (!name || (choosing && name === search))) return;
    const draft = day ? form.entered() : form.item;
    adding.pause(named("problem" in draft ? form.item : draft), form.trip);
  }
  const plan = (id: ActivityId) => finish(() => adding.plan(id, ...when(), parentId));
  const openDetails = () => {
    const entered = form.dirty || !!name;
    const open = (draft: ItemDraft) =>
      finish(() => adding.openDetails(entered ? named(draft) : draft, form.trip, entered));
    if (day) void form.submit(sure(state.form.current), open);
    else open(form.item);
  };
  function submit() {
    const first = groups[0]?.activities[0];
    if (choosing) {
      if (!first) startNew();
      else if (search) plan(first.id);
      return;
    }
    setNameMissing(!name);
    if (!name) state.focusFirst();
    else if (day) void form.submit(sure(state.form.current));
    else finish(() => adding.save(named(form.item), form.trip));
  }
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label={
        day
          ? `Choose activity for ${dayName(day)}${minute === undefined ? "" : " at " + clockLabel(minute)}`
          : "New activity"
      }
      step={choosing ? "choose" : "new"}
      steady={!!day}
      error={choosing ? "" : nameMissing ? "Enter a name." : form.error}
      errorId={form.errorId}
      other={
        day && (
          <button
            type="button"
            className="add-choice"
            aria-label="Quick item"
            onClick={() => finish(() => adding.quick(...when(), name || search || undefined, parentId))}
          >
            <CircleDot size={16} />
            <span>Quick item</span>
            <small>Itinerary only</small>
          </button>
        )
      }
      leave={leave}
      submit={submit}
    >
      {choosing ? (
        <ChooseSaved
          icon={MapPinPlus}
          words="New activity"
          noun="activities"
          or="Or add a saved one"
          query={query}
          setQuery={setQuery}
          startNew={startNew}
          groups={groups}
          planned={planned}
          choose={plan}
        />
      ) : (
        <>
          {canChoose && <BackToSaved noun="activities" back={() => setChoosing(true)} />}
          <NameField
            icon={MapPinPlus}
            placeholder="Activity name"
            value={title}
            change={(value) => {
              setTitle(value);
              setNameMissing(false);
              if (!value.trim() && form.item.placeId) form.dispatch({ type: "item", values: noPlace });
            }}
            places={{
              trip,
              address: form.item.location,
              choose: ({ name, ...values }) => {
                setTitle(name);
                setNameMissing(false);
                form.dispatch({ type: "item", values });
              },
            }}
          />
          <NewActivityFields
            form={form}
            planned={!!day}
            type={type}
            changeType={(next) => form.dispatch({ type: "item", values: { ...next, typed: true } })}
            openDetails={openDetails}
          />
        </>
      )}
    </WindowForm>
  );
}
