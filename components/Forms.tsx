"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Bookmark, CalendarDays, Clock3, Trash2, X } from "lucide-react";
import {
  addDays,
  clockFields,
  daysBetween,
  emptyTrip,
  newId,
  timeMinutes,
  type Category,
  type Item,
  type Trip,
} from "@/lib/model";
import { isCalendarDate } from "@/lib/legacy";
import Options from "./Options";

export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdropPressed = useRef(false);
  const heading = useId();

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => element.close();
  }, []);

  function outsideDialog(event: {
    target: EventTarget;
    currentTarget: HTMLDialogElement;
    clientX: number;
    clientY: number;
  }) {
    if (event.target !== event.currentTarget) return false;
    const { left, right, top, bottom } =
      event.currentTarget.getBoundingClientRect();
    return (
      event.clientX < left ||
      event.clientX > right ||
      event.clientY < top ||
      event.clientY > bottom
    );
  }

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = outsideDialog(event);
      }}
      onClick={(event) => {
        if (backdropPressed.current && outsideDialog(event)) onClose();
        backdropPressed.current = false;
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <button
          type="button"
          className="icon"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export const categoryNames: Record<Category, string> = {
  activity: "Activity",
  food: "Food & drink",
  hotel: "Stay",
  transport: "Transport",
};

type Placement = "library" | "anytime" | "timed";
type PlanType = "activity" | "block" | "choice";

const placementOptions = [
  { value: "library", label: "Library", Icon: Bookmark },
  { value: "anytime", label: "Anytime", Icon: CalendarDays },
  { value: "timed", label: "Timed", Icon: Clock3 },
] as const;

function timeString(minutes: number): string {
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

function clockTime(time: string | null): string {
  return time ? timeString(timeMinutes(time) % 1440) : "";
}

function defaultEnd(start: string): string {
  return timeString(Math.min(timeMinutes(start) + 60, 2879));
}

export function blankItem(
  date: string | null,
  time: string | null,
  category: Category,
): Item {
  return {
    id: newId(),
    title: "",
    category,
    date,
    time,
    endTime: time ? defaultEnd(time) : null,
    endDate: category === "hotel" && date ? addDays(date, 1) : null,
    location: "",
    notes: "",
    url: "",
    booked: false,
  };
}

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isWebUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function ItemForm({
  initial,
  trip,
  isNew,
  busy,
  onSave,
  onDelete,
}: {
  initial: Item;
  trip: Trip;
  isNew: boolean;
  busy: boolean;
  onSave: (item: Item) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [item, setItem] = useState(initial);
  const [type, setType] = useState<PlanType>(
    initial.kind === "block"
      ? "block"
      : initial.options
        ? "choice"
        : "activity",
  );
  const [placement, setPlacement] = useState<Placement>(
    initial.time || initial.kind === "block"
      ? "timed"
      : initial.date
        ? "anytime"
        : "library",
  );
  const [start, setStart] = useState(clockTime(initial.time));
  const [end, setEnd] = useState(
    clockTime(
      initial.endTime || (initial.time ? defaultEnd(initial.time) : null),
    ),
  );
  const [late, setLate] = useState(
    Boolean(initial.time && timeMinutes(initial.time) >= 1440),
  );
  const [tags, setTags] = useState(initial.tags?.join(", ") ?? "");
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const regionsId = useId();

  const inPlan = placement !== "library";
  const block = type === "block";
  const choice = type === "choice";
  const stay = type === "activity" && item.category === "hotel";
  const timed = inPlan && (placement === "timed" || block || choice) && !stay;
  const occurrence = inPlan && (timed || stay);
  const booked =
    occurrence && (choice ? Boolean(item.bookedActivityId) : item.booked);
  const date = item.date ?? trip.startDate;
  const lastCheckout = addDays(trip.endDate, 1);
  const outings = useMemo(
    () =>
      trip.blocks.map((entry) => ({
        id: entry.id,
        title: entry.title,
        ...clockFields(entry.time),
      })),
    [trip.blocks],
  );
  const visibleBlocks =
    inPlan && !block && !stay
      ? outings.filter(
          (entry) => entry.date === date || entry.id === item.blockId,
        )
      : [];

  function change<K extends keyof Item>(key: K, value: Item[K]) {
    setItem((current) => ({ ...current, [key]: value }));
  }

  function changeDay(day: string) {
    setItem((current) => {
      const currentDay = current.date ?? trip.startDate;
      const nights =
        isCalendarDate(currentDay) && isCalendarDate(current.endDate)
          ? Math.max(1, daysBetween(currentDay, current.endDate))
          : 1;
      return {
        ...current,
        date: day,
        endDate:
          stay && isCalendarDate(day) ? addDays(day, nights) : current.endDate,
        blockId: day === current.date ? current.blockId : null,
      };
    });
  }

  function startTimed() {
    if (!start) {
      setStart("09:00");
      setEnd("10:00");
    }
  }

  function changePlacement(next: Placement) {
    setPlacement(next);
    if (next === "timed") startTimed();
  }

  function changeType(next: PlanType) {
    setType(next);
    if (next !== "activity") {
      setPlacement("timed");
      startTimed();
    }
  }

  function changeStart(next: string) {
    setStart(next);
    if (next && (!end || (start && end === clockTime(defaultEnd(start))))) {
      setEnd(clockTime(defaultEnd(next)));
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");

    const title = item.title.trim();
    const region = item.region?.trim() ?? "";
    const url = item.url.trim();
    if (!title) return setError("Enter a name.");
    if (block && !region) return setError("Enter a region for this block.");
    if (url && !isWebUrl(url))
      return setError("Enter a website starting with https:// or http://.");
    if (
      inPlan &&
      (!isCalendarDate(date) || date < trip.startDate || date > trip.endDate)
    ) {
      return setError("Choose a day within this trip.");
    }
    const checkout = stay && inPlan ? (item.endDate ?? addDays(date, 1)) : null;
    if (
      checkout !== null &&
      (!isCalendarDate(checkout) || checkout <= date || checkout > lastCheckout)
    ) {
      return setError(
        "Choose a checkout date after check-in and within the trip.",
      );
    }

    let time: string | null = null;
    let endTime: string | null = null;
    if (timed) {
      if (!start || !end)
        return setError("Enter both a start and an end time.");
      const startMinutes = timeMinutes(start);
      const endMinutes = timeMinutes(end);
      const offset = late ? 1440 : 0;
      const finish =
        offset + endMinutes + (endMinutes < startMinutes ? 1440 : 0);
      if (finish <= startMinutes + offset || finish >= 2880)
        return setError("Choose an end time after the start.");
      time = timeString(startMinutes + offset);
      endTime = timeString(finish);
    }

    const options = choice
      ? (item.options ?? []).map((option) => ({
          ...option,
          title: option.title.trim(),
        }))
      : undefined;
    if (options && !options.length) return setError("Add an alternative.");
    if (options?.some((option) => !option.title))
      return setError("Add a name for each alternative.");
    const selectedBlock = visibleBlocks.find(
      (entry) => entry.id === item.blockId,
    );

    const kind = block
      ? "block"
      : !inPlan
        ? "activity"
        : stay
          ? "stay"
          : timed
            ? "visit"
            : "idea";
    try {
      await onSave({
        ...item,
        title,
        kind,
        category: block
          ? "activity"
          : choice && item.category === "hotel"
            ? "activity"
            : item.category,
        date: inPlan ? date : null,
        time,
        endTime,
        endDate: checkout,
        location: item.location.trim(),
        region,
        tags: [
          ...new Set(
            tags
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
          ),
        ],
        url,
        booked,
        bookedActivityId: choice && booked ? item.bookedActivityId : undefined,
        bookingReference: booked
          ? item.bookingReference?.trim() || undefined
          : undefined,
        blockId: selectedBlock?.id ?? null,
        options,
        primaryOptionId: choice ? (item.primaryOptionId ?? null) : undefined,
      });
    } catch (failure) {
      setError(message(failure, "Could not save this item. Please try again."));
    }
  }

  async function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setError("");
    try {
      await onDelete();
    } catch (failure) {
      setError(
        message(failure, "Could not delete this item. Please try again."),
      );
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy}>
      <label>
        Name
        <input
          autoFocus
          data-autofocus
          required
          value={item.title}
          onChange={(event) => change("title", event.target.value)}
          placeholder={block ? "Explore Gion" : "Activity, place or stay"}
        />
      </label>
      {isNew && (
        <label>
          Type
          <select
            value={type}
            onChange={(event) => changeType(event.target.value as PlanType)}
          >
            <option value="activity">Activity</option>
            <option value="block">Region block</option>
            <option value="choice">Alternatives</option>
          </select>
        </label>
      )}
      {!block && (
        <label>
          Category
          <select
            value={
              choice && item.category === "hotel" ? "activity" : item.category
            }
            onChange={(event) =>
              change("category", event.target.value as Category)
            }
          >
            {(Object.keys(categoryNames) as Category[])
              .filter((category) => !choice || category !== "hotel")
              .map((category) => (
                <option key={category} value={category}>
                  {categoryNames[category]}
                </option>
              ))}
          </select>
        </label>
      )}
      {!block && !choice && (
        <div className="seg" role="group" aria-label="Placement">
          {placementOptions
            .filter((option) => option.value !== "timed" || !stay)
            .map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={
                  placement === value || (stay && inPlan && value === "anytime")
                }
                onClick={() => changePlacement(value)}
              >
                <Icon size={15} aria-hidden="true" />
                {stay && value === "anytime" ? "On itinerary" : label}
              </button>
            ))}
        </div>
      )}
      {inPlan && (
        <div className={stay ? "fields" : undefined}>
          <label>
            {stay ? "Check-in" : "Day"}
            <input
              type="date"
              required
              min={trip.startDate}
              max={trip.endDate}
              value={date}
              onChange={(event) => changeDay(event.target.value)}
            />
          </label>
          {stay && (
            <label>
              Checkout
              <input
                type="date"
                required
                min={isCalendarDate(date) ? addDays(date, 1) : trip.startDate}
                max={lastCheckout}
                value={
                  item.endDate ?? (isCalendarDate(date) ? addDays(date, 1) : "")
                }
                onChange={(event) => change("endDate", event.target.value)}
              />
            </label>
          )}
        </div>
      )}
      {timed && (
        <>
          <div className="fields">
            <label>
              Start time
              <input
                type="time"
                required
                value={start}
                onChange={(event) => changeStart(event.target.value)}
              />
            </label>
            <label>
              End time
              <input
                type="time"
                required
                value={end}
                onChange={(event) => setEnd(event.target.value)}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={late}
              onChange={(event) => setLate(event.target.checked)}
            />
            Starts after midnight
          </label>
        </>
      )}
      {!block && !stay && inPlan && visibleBlocks.length > 0 && (
        <label>
          Region outing
          <select
            value={item.blockId ?? ""}
            onChange={(event) => change("blockId", event.target.value || null)}
          >
            <option value="">None</option>
            {visibleBlocks.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {!choice && (
        <>
          <label>
            Region
            <input
              required={block}
              list={regionsId}
              value={item.region ?? ""}
              onChange={(event) => change("region", event.target.value)}
            />
          </label>
          <datalist id={regionsId}>
            {trip.regions.map((region) => (
              <option key={region.id} value={region.name} />
            ))}
          </datalist>
        </>
      )}
      {!block && !choice && (
        <>
          <label>
            Location
            <input
              value={item.location}
              onChange={(event) => change("location", event.target.value)}
              placeholder="Place or address"
            />
          </label>
          <label>
            Categories{" "}
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="Separate categories with commas"
            />
          </label>
        </>
      )}
      {choice && (
        <Options item={item} activities={trip.activities} onChange={setItem} />
      )}
      {!block && (
        <details>
          <summary>
            {occurrence ? "Notes & booking" : "Notes & website"}
          </summary>
          <div className="extra">
            {!choice && (
              <label>
                Activity notes
                <textarea
                  value={item.activityNotes ?? ""}
                  onChange={(event) =>
                    change("activityNotes", event.target.value)
                  }
                />
              </label>
            )}
            {!choice && (
              <label>
                Website
                <input
                  type="url"
                  value={item.url}
                  onChange={(event) => change("url", event.target.value)}
                />
              </label>
            )}
            {occurrence && (
              <label>
                {stay ? "Stay notes" : "Visit notes"}
                <textarea
                  value={item.notes}
                  onChange={(event) => change("notes", event.target.value)}
                />
              </label>
            )}
            {occurrence && !choice && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={item.booked}
                  onChange={(event) => change("booked", event.target.checked)}
                />
                Booked
              </label>
            )}
            {occurrence && choice && (
              <label>
                Booked alternative
                <select
                  value={item.bookedActivityId ?? ""}
                  onChange={(event) => {
                    const bookedActivityId = event.target.value || undefined;
                    setItem((current) => ({
                      ...current,
                      bookedActivityId,
                      bookingReference: undefined,
                    }));
                  }}
                >
                  <option value="">None</option>
                  {item.options?.map((option, index) => (
                    <option key={option.id} value={option.id}>
                      {option.title || "Option " + (index + 1)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {booked && (
              <label>
                Booking reference
                <input
                  value={item.bookingReference ?? ""}
                  onChange={(event) =>
                    change("bookingReference", event.target.value)
                  }
                />
              </label>
            )}
          </div>
        </details>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        {!isNew && (
          <button
            type="button"
            className="danger"
            disabled={busy}
            onClick={() => void remove()}
          >
            <Trash2 size={15} aria-hidden="true" />
            {confirmDelete ? "Confirm delete" : "Delete"}
          </button>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "Saving…"
            : !isNew
              ? "Save changes"
              : inPlan
                ? "Add item"
                : "Save activity"}
        </button>
      </footer>
    </form>
  );
}

export function NewTrip({
  onSave,
  busy,
}: {
  onSave: (trip: Trip) => Promise<void>;
  busy: boolean;
}) {
  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [zone, setZone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  );
  const [error, setError] = useState("");
  const tripId = useRef<string | null>(null);
  const zonesId = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!title.trim() || !destination.trim())
      return setError("Add a trip name and destination.");
    if (!isCalendarDate(start) || !isCalendarDate(end) || start > end)
      return setError("Choose a start and end date in order.");
    const timeZone = zone.trim();
    try {
      Intl.DateTimeFormat("en", { timeZone });
    } catch {
      return setError("Choose a valid destination time zone.");
    }
    setError("");
    try {
      tripId.current ??= newId();
      await onSave(
        emptyTrip({
          id: tripId.current,
          title: title.trim(),
          destination: destination.trim(),
          startDate: start,
          endDate: end,
          timeZone,
        }),
      );
    } catch (failure) {
      setError(
        message(failure, "Could not create this trip. Please try again."),
      );
    }
  }

  return (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy}>
      <label>
        Trip name
        <input
          autoFocus
          data-autofocus
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Summer in Italy"
        />
      </label>
      <label>
        Destination
        <input
          required
          value={destination}
          onChange={(event) => setDestination(event.target.value)}
          placeholder="Florence, Italy"
        />
      </label>
      <div className="fields">
        <label>
          Start date
          <input
            type="date"
            required
            value={start}
            onChange={(event) => {
              setStart(event.target.value);
              if (end < event.target.value) setEnd(event.target.value);
            }}
          />
        </label>
        <label>
          End date
          <input
            type="date"
            required
            min={start}
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
      </div>
      <label>
        Destination time zone
        <input
          required
          value={zone}
          list={zonesId}
          onChange={(event) => setZone(event.target.value)}
        />
      </label>
      <datalist id={zonesId}>
        <option value="UTC" />
        {Intl.supportedValuesOf?.("timeZone").map((timeZone) => (
          <option key={timeZone} value={timeZone} />
        ))}
      </datalist>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <footer>
        <button className="primary" disabled={busy}>
          {busy ? "Creating…" : "Create trip"}
        </button>
      </footer>
    </form>
  );
}
