"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
  type SubmitEvent,
  use,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowLeft, CircleDot, MapPinPlus, Search } from "lucide-react";
import { type AgendaItem, clockLabel, formatDate, type ItemDraft, minuteTime } from "@/lib/model";
import { suggestedType } from "@/lib/suggestedType";
import { blankItem } from "../ui/items";
import { useTyping } from "../ui/windows/DetailLine";
import { useVisitForm } from "../visits/useVisitForm";
import { type Adding, AddingTo } from "./adding";
import { NewActivityFields } from "./NewActivityFields";
import { SavedChoices } from "./SavedChoices";
import { canPlan, choiceGroups, plannedActivities } from "./savedChoices";

function useShownAtOnce(form: RefObject<HTMLFormElement | null>, choosing: boolean) {
  useLayoutEffect(() => {
    form.current!.showPopover();
  }, [form]);
  useLayoutEffect(() => {
    form.current!.querySelector<HTMLElement>("[data-first]")!.focus({ preventScroll: true });
  }, [form, choosing]);
}

function moveInList(event: KeyboardEvent<HTMLFormElement>) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  const stops = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(".add-new, .search-input input, .add-choice"),
  ];
  const at = stops.indexOf(event.target as HTMLElement);
  if (!step || at < 0) return;
  event.preventDefault();
  stops[at + step]?.focus();
}

type AddWindowProps = {
  day?: string;
  minute?: number;
  parentId?: string;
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
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const canChoose = !!day && canPlan(trip).length > 0;
  const [choosing, setChoosing] = useState(canChoose && !startNaming);
  const [nameMissing, setNameMissing] = useState(false);
  const window = useRef<HTMLFormElement>(null);
  const finished = useRef(false);
  const [initial] = useState<ItemDraft>(() => ({
    ...blankItem(day ?? null, time ?? null, "activity"),
    endTime: null,
    parentId,
  }));
  useShownAtOnce(window, choosing);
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
    ? choiceGroups(trip, search, [...near, ...adding.entries.filter((item) => item.date === day)], planned)
    : [];
  const { category, subcategory = "" } = form.item;
  const type =
    form.item.typed && (category === "activity" || category === "food")
      ? { category, subcategory }
      : suggestedType(name);
  const named = (draft: ItemDraft): ItemDraft => ({ ...draft, ...type, typed: true, title: name });

  const focusName = () => window.current!.querySelector<HTMLElement>("[data-first]")!.focus();
  function when() {
    const draft = form.entered();
    return "problem" in draft ? ([day!, time] as const) : ([draft.date!, draft.time ?? undefined] as const);
  }
  function startNew() {
    if (!name) setTitle(search);
    setChoosing(false);
  }
  function finish(act: () => void) {
    finished.current = true;
    window.current?.hidePopover();
    onClose();
    act();
  }
  function leave() {
    const entered = form.dirty || (!!name && !(choosing && name === search));
    onClose();
    if (!entered) return;
    const draft = day ? form.entered() : form.item;
    adding.pause(named("problem" in draft ? form.item : draft), form.trip);
  }
  const plan = (id: string) => finish(() => adding.plan(id, ...when(), parentId));
  const openDetails = () => {
    const entered = form.dirty || !!name;
    const open = (draft: ItemDraft) =>
      finish(() => adding.openDetails(entered ? named(draft) : draft, form.trip, entered));
    if (day) void form.submit(window.current!, open);
    else open(form.item);
  };
  function submit(event: SubmitEvent) {
    event.preventDefault();
    const first = groups[0]?.activities[0];
    if (choosing) {
      if (!first) startNew();
      else if (search) plan(first.id);
      return;
    }
    setNameMissing(!name);
    if (!name) focusName();
    else if (day) void form.submit(window.current!);
    else finish(() => adding.save(named(form.item), form.trip));
  }
  const error = choosing ? "" : nameMissing ? "Enter a name." : form.error;
  return (
    <form
      ref={window}
      popover="auto"
      className="view-menu add-window"
      data-for={day ? "day" : "list"}
      style={{ "--menu-anchor": anchor } as CSSProperties}
      role="group"
      aria-label={
        day
          ? `Choose activity for ${formatDate(day)}${minute === undefined ? "" : " at " + clockLabel(minute)}`
          : "New activity"
      }
      noValidate
      onSubmit={submit}
      onKeyDown={moveInList}
      onToggle={(event) => event.newState === "closed" && !finished.current && leave()}
    >
      {choosing ? (
        <>
          <button type="button" className="primary add-new" data-first onClick={startNew}>
            <MapPinPlus size={16} aria-hidden="true" />
            New activity
          </button>
          <p className="add-saved">Or add a saved one</p>
          <label className="search-input">
            <Search size={16} aria-hidden="true" />
            <input
              aria-label="Search saved activities"
              placeholder="Search saved activities"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <SavedChoices groups={groups} planned={planned} choose={plan} />
        </>
      ) : (
        <>
          {canChoose && (
            <button type="button" className="add-back" onClick={() => setChoosing(true)}>
              <ArrowLeft size={16} aria-hidden="true" />
              Saved activities
            </button>
          )}
          <label className="search-input">
            <MapPinPlus size={16} aria-hidden="true" />
            <input
              data-first
              aria-label="Name"
              placeholder="Activity name"
              autoComplete="off"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setNameMissing(false);
              }}
            />
          </label>
          <NewActivityFields
            form={form}
            planned={!!day}
            type={type}
            changeType={(next) => form.setItem((item) => ({ ...item, ...next, typed: true }))}
            openDetails={openDetails}
          />
        </>
      )}
      {error && (
        <p id={form.errorId} className="error" role="alert">
          {error}
        </p>
      )}
      {day && !error && (
        <div className="add-other">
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
        </div>
      )}
    </form>
  );
}
