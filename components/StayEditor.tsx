import { useItineraryNames } from "./ItineraryNames";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Plus } from "lucide-react";
import {
  addDays,
  formatDate,
  formatTime,
  newRow,
  samePeople,
  stayOptions,
  stayStatus,
  travelerNames,
  tripDays,
  type HotelStay,
  type NightOverride,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import {
  dateRange,
  defaultGuests,
  nightCount,
  nightInfo,
  nightsLabel,
  quoteAmounts,
  sameDates,
  stayWord,
  type Dates,
} from "@/lib/accommodation";
import { changeNight, deleteEntry, saveStay } from "@/lib/planning";
import type { VisitEditor } from "./useVisitPanels";
import { RemoveDialog } from "./RemoveDialog";
import { candidate, Comparison, money, OptionFields, type Candidate } from "./StayOptions";
import { PanelHeader } from "./ActivityPanel";

function missingAfterEdit(trip: Trip, before: HotelStay, after: HotelStay) {
  const people = trip.travelers.length ? trip.travelers : [{ id: "", name: "" }];
  const groups = new Map<string, string[]>();
  for (const person of people) {
    if (before.travelerIds && !before.travelerIds.includes(person.id)) continue;
    const missing = tripDays({ startDate: before.checkIn, endDate: addDays(before.checkOut, -1) }).filter(
      (day) => {
        if (day === trip.endDate) return false;
        const covered = [...trip.stays.filter((s) => s.id !== before.id), after].some(
          (s) =>
            (!s.travelerIds || s.travelerIds.includes(person.id)) && s.checkIn <= day && s.checkOut > day,
        );
        return !covered && nightInfo(trip, day, person.id).status === "Needs accommodation";
      },
    );
    if (!missing.length) continue;
    const key = missing.join(",");
    const names = groups.get(key) ?? [];
    names.push(person.name);
    groups.set(key, names);
  }
  return Array.from(groups, ([key, names]) => {
    const days = key.split(",");
    const who = names.length === people.length && people.length > 1 ? "Everyone" : names.join(", ");
    const dates =
      days.length > 2 && addDays(days[0], days.length - 1) === days.at(-1)
        ? formatDate(days[0]) + " – " + formatDate(days.at(-1)!)
        : days.map((day) => formatDate(day)).join(", ");
    return who ? who + " · " + dates : dates;
  });
}

export default function StayEditor({
  editor,
  visible,
  comparison,
  busy,
  cancel,
  close,
  dirty,
  save,
  schedule,
}: {
  editor: VisitEditor;
  visible: boolean;
  comparison: HTMLElement | null;
  busy: boolean;
  cancel: () => void;
  close: () => void;
  dirty: () => void;
  save: (next: Trip, day: string) => Promise<void>;
  schedule: (day: string, time: string, kind: "check-in" | "check-out", hotel: string) => void;
}) {
  const labels = useItineraryNames();
  const { base: trip, initial, travelerId } = editor;
  const original = trip.stays.find((s) => s.id === initial.id);
  const hotels = trip.activities
    .filter((a) => a.kind === "hotel")
    .sort((a, b) => a.name.localeCompare(b.name));
  const blank = (): SavedActivity => ({
    ...newRow(trip),
    name: initial.activityId ? "" : initial.title,
    kind: "hotel",
    regionId: null,
    categoryIds: [],
  });
  const [options, setOptions] = useState<Candidate[]>(() =>
    original
      ? stayOptions(original).map((o) =>
          candidate(
            hotels.find((a) => a.id === o.activityId)!,
            original,
          ),
        )
      : editor.stayCandidates
        ? editor.stayCandidates.map((id) => candidate(hotels.find((a) => a.id === id)!))
        : [candidate(hotels.find((a) => a.id === initial.activityId) ?? blank())],
  );
  const drafts = useRef(new Map<string, Candidate>());
  const [index, select] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.activityId === initial.activityId),
    ),
  );
  const [chosen, choose] = useState(original?.comparing ? undefined : original?.activityId);
  const [dates, setDates] = useState<Dates>({ checkIn: initial.date!, checkOut: initial.endDate! });
  const [arrival, setArrival] = useState(original?.arrival);
  const [departure, setDeparture] = useState(original?.departure);
  const [notes, setNotes] = useState(original?.notes);
  const [assigned, assign] = useState(original?.travelerIds);
  const [manual, setManual] = useState(!!original);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [alternative, setAlternative] = useState("");
  const [name, setName] = useState("");
  const [wide, setWide] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const active = options[index];
  const property = active.property;
  const multi = options.length > 1;
  const primary = multi ? options.find((o) => o.activityId === chosen) : options[0];
  const current = primary ?? options[0];
  const validDates =
    !!dates.checkIn &&
    dates.checkIn >= trip.startDate &&
    dates.checkIn <= trip.endDate &&
    dates.checkOut > dates.checkIn &&
    dates.checkOut <= addDays(trip.endDate, 1);
  const auto =
    validDates && !manual
      ? defaultGuests(trip, travelerId, dates.checkIn, arrival || current.property.policyIn)
      : undefined;
  const guests = (manual ? assigned : auto) ?? trip.travelers.map((t) => t.id);
  const person = trip.travelers.find((t) => t.id === travelerId);
  const info = nightInfo(trip, initial.date!, person?.id);
  const [override, setOverride] = useState(false);
  const [status, setStatus] = useState<NightOverride["status"] | "">(
    info.override?.status ?? (info.leg ? "" : "No accommodation needed"),
  );
  const [reason, setReason] = useState(info.override?.reason ?? "");
  const changed = !editor.fresh && editor.dirty;
  const price = money(active, dates);
  const beforePrice =
    original && stayOptions(original).find((o) => o.activityId === active.activityId)?.quote;
  const priceChanged =
    beforePrice &&
    (beforePrice.amount !== active.quote?.amount ||
      beforePrice.basis !== active.basis ||
      beforePrice.currency !== active.currency);
  const stay: HotelStay = {
    ...newRow(trip, initial.id),
    ...dates,
    notes,
    arrival,
    departure,
    activityId: current.activityId,
    comparing: !primary || undefined,
    travelerIds: guests.length < trip.travelers.length ? guests : undefined,
    options: options.map(({ activityId, quote, deadline, link, notes }) => ({
      activityId,
      quote,
      deadline,
      link,
      notes,
    })),
    bookings: options.flatMap((o) => (o.booking ? [o.booking] : [])),
  };
  const missing = original && validDates ? missingAfterEdit(trip, original, stay) : [];
  const stale = options.filter((o) => o.quote && !sameDates(o.quote.dates, dates));
  const pending = options.filter((o) => !hotels.some((a) => a.id === o.activityId));
  const update = (changes: Partial<Candidate>) => {
    setOptions(options.map((o, i) => (i === index ? { ...o, ...changes } : o)));
    dirty();
  };
  useEffect(() => {
    const media = window.matchMedia("(min-width: 851px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (visible)
      form.current
        ?.querySelector<HTMLElement>("input[placeholder='Hotel or place to stay'], input[type=date], select")
        ?.focus({ preventScroll: true });
  }, [visible]);
  useEffect(() => {
    if (editor.stayDates) setDates(editor.stayDates);
  }, [editor.stayDates]);
  const available = hotels.filter((a) => !options.some((o) => o.activityId === a.id));
  function addOption() {
    const hotel = available.find((a) => a.id === alternative) ?? { ...blank(), name: name.trim() };
    if (!hotel.name) return setError("Name a hotel or select a saved place.");
    setOptions([
      ...options,
      drafts.current.get(hotel.id) ?? { ...candidate(hotel), currency: active.currency },
    ]);
    select(options.length);
    if (!multi) choose(original ? active.activityId : undefined);
    setAlternative("");
    setName("");
    setAdding(false);
    setError("");
    dirty();
  }
  function focusField(i: number, field: string) {
    select(i);
    requestAnimationFrame(() => {
      const input = form.current?.querySelector<HTMLInputElement>("input[name=" + field + "]");
      const details = input?.closest("details");
      if (details) details.open = true;
      input?.focus();
      input?.scrollIntoView({ block: "center" });
    });
  }
  async function submit() {
    setError("");
    try {
      if (override) {
        const forId = info.override && !info.override.travelerId ? undefined : person?.id;
        return await save(
          changeNight(trip, initial.date!, forId, status || undefined, reason),
          initial.date!,
        );
      }
      if (adding) return addOption();
      if (!validDates)
        throw Error(
          "Choose a check-in during the trip and a later checkout by " +
            formatDate(addDays(trip.endDate, 1)) +
            ".",
        );
      if (trip.travelers.length && !guests.length) throw Error("Select at least one traveler.");
      for (const [i, o] of options.entries()) {
        if (o.quote && (!o.quote.dates.checkIn || o.quote.dates.checkOut <= o.quote.dates.checkIn)) {
          focusField(i, "price");
          throw Error("Confirm the quote for the new dates.");
        }
        if (o.quote && !/^[A-Z]{3}$/.test(o.currency)) {
          focusField(i, "currency");
          throw Error("Enter a three-letter currency for " + o.property.name + ", such as JPY.");
        }
        if (o.link && (!URL.canParse(o.link) || !/^https?:\/\//i.test(o.link))) {
          focusField(i, "bookingLink");
          throw Error("Start the booking link with https:// or http://.");
        }
      }
      await save(
        saveStay(
          trip,
          stay,
          pending.map((o) => o.property),
        ),
        dates.checkIn,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t save this stay.");
    }
  }
  const compare = multi && !override && (
    <Comparison
      trip={trip}
      options={options}
      dates={dates}
      active={index}
      chosen={chosen}
      select={(i) => {
        select(i);
        form.current?.querySelector<HTMLInputElement>("[name=price]")?.focus();
      }}
      choose={(id) => {
        choose(id);
        dirty();
      }}
    />
  );
  const portal = visible && comparison && wide;
  // The comparison is above the hotel list. Reveal it once on opening, without
  // moving focus out of the editor or scrolling again on every price edit.
  useEffect(() => {
    if (!portal || !multi || override) return;
    const frame = requestAnimationFrame(() => comparison?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [portal, multi, override, comparison]);
  return (
    <>
      <PanelHeader
        title={override ? "Edit night" : original ? "Edit stay" : "Add stay"}
        close={close}
        dirty={editor.dirty}
        remove={original && (() => setDeleting(true))}
        disabled={busy}
      />
      <form
        className="form stay-form"
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onChange={() => {
          dirty();
          setError("");
        }}
      >
        <div className="panel-inputs stay-inputs">
          {!original && (
            <div>
              <button
                type="button"
                className="activity-link"
                onClick={() => {
                  setOverride(!override);
                  setError("");
                }}
              >
                {override
                  ? "Add a stay instead"
                  : info.status === "Needs accommodation" && !info.override
                    ? "No stay needed?"
                    : stayWord(info.status) + " · Change"}
              </button>
            </div>
          )}
          {override ? (
            <>
              <h3>
                {formatDate(initial.date!)} ·{" "}
                {info.override && !info.override.travelerId
                  ? "Everyone"
                  : person
                    ? (labels.get(person.id) ?? person.name)
                    : "Your night"}
              </h3>
              <label>
                Night
                <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                  <option value="">Automatic · {stayWord(info.automatic)}</option>
                  <option value="No accommodation needed">{stayWord("No accommodation needed")}</option>
                  <option value="Needs accommodation">{stayWord("Needs accommodation")}</option>
                  <option>In transit</option>
                </select>
              </label>
              {info.leg && (
                <small>
                  {info.leg.route ? info.leg.route.from + " → " + info.leg.route.to : "Transport"} covers
                  midnight to 5 AM on the departure clock.
                </small>
              )}
              {status && (
                <label>
                  Explanation
                  <input value={reason} onChange={(e) => setReason(e.target.value)} />
                </label>
              )}
              <small>Applies only to this night. Existing stays take priority.</small>
            </>
          ) : (
            <>
              {!original && !multi && (
                <>
                  {!!hotels.length && (
                    <label>
                      Saved hotel
                      <select
                        value={pending.length ? "" : property.id}
                        onChange={(e) => {
                          drafts.current.set(pending.length ? "" : property.id, active);
                          const a = hotels.find((a) => a.id === e.target.value);
                          setOptions([drafts.current.get(e.target.value) ?? candidate(a ?? blank())]);
                        }}
                      >
                        <option value="">Enter a new place</option>
                        {hotels.map((a) => (
                          <option value={a.id} key={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!!pending.length && (
                    <label>
                      Name
                      <input
                        required
                        placeholder="Hotel or place to stay"
                        value={property.name}
                        onChange={(e) => update({ property: { ...property, name: e.target.value } })}
                      />
                    </label>
                  )}
                </>
              )}
              {original && !multi && <h3>{property.name}</h3>}
              <div className="fields">
                <label>
                  Check-in
                  <input
                    type="date"
                    required
                    value={dates.checkIn}
                    min={trip.startDate}
                    max={trip.endDate}
                    onChange={(e) => {
                      const day = e.target.value;
                      setDates({
                        checkIn: day,
                        checkOut:
                          day && (!dates.checkOut || day >= dates.checkOut)
                            ? addDays(day, validDates ? nightCount(dates) : 1)
                            : dates.checkOut,
                      });
                    }}
                  />
                </label>
                <label>
                  Checkout
                  <input
                    type="date"
                    required
                    min={dates.checkIn && addDays(dates.checkIn, 1)}
                    max={addDays(trip.endDate, 1)}
                    value={dates.checkOut}
                    onChange={(e) => setDates({ ...dates, checkOut: e.target.value })}
                  />
                </label>
              </div>
              {validDates && (
                <div className="stay-move">
                  <strong>{nightsLabel(dates)}</strong>
                  <label>
                    Move entire stay
                    <select
                      value={dates.checkIn}
                      onChange={(e) =>
                        setDates({
                          checkIn: e.target.value,
                          checkOut: addDays(e.target.value, nightCount(dates)),
                        })
                      }
                    >
                      {tripDays(trip)
                        .filter((d) => addDays(d, nightCount(dates)) <= addDays(trip.endDate, 1))
                        .map((day) => (
                          <option key={day} value={day}>
                            {dateRange({ checkIn: day, checkOut: addDays(day, nightCount(dates)) })}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              )}
              {trip.travelers.length > 1 && (
                <details className="stay-guests">
                  <summary>
                    Staying ·{" "}
                    {guests.length === trip.travelers.length
                      ? "Everyone"
                      : travelerNames(trip, guests, undefined, labels) || "Choose travelers"}
                  </summary>
                  <div className="buttons">
                    {trip.travelers.map((t) => (
                      <label key={t.id} className="check">
                        <input
                          type="checkbox"
                          checked={guests.includes(t.id)}
                          onChange={(e) => {
                            setManual(true);
                            assign(e.target.checked ? [...guests, t.id] : guests.filter((id) => id !== t.id));
                          }}
                        />
                        {labels.get(t.id) ?? t.name}
                      </label>
                    ))}
                  </div>
                </details>
              )}
              {portal ? createPortal(compare, comparison) : compare}
              {multi && (
                <label>
                  Edit hotel option
                  <select value={index} onChange={(e) => select(Number(e.target.value))}>
                    {options.map((o, i) => (
                      <option key={o.activityId} value={i}>
                        {o.property.name}
                        {chosen === o.activityId ? " · Chosen" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <OptionFields
                active={active}
                original={original}
                multi={multi}
                dates={dates}
                validDates={validDates}
                update={update}
              />
              {adding ? (
                <div className="extra">
                  {!!available.length && (
                    <label>
                      Compare with
                      <select value={alternative} onChange={(e) => setAlternative(e.target.value)}>
                        <option value="">New hotel</option>
                        {available.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!alternative && (
                    <label>
                      Another hotel
                      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
                    </label>
                  )}
                  <div className="buttons">
                    <button type="button" className="outline-new" onClick={addOption}>
                      Add option
                    </button>
                    <button
                      className="activity-link"
                      type="button"
                      onClick={() => {
                        setAdding(false);
                        setAlternative("");
                        setName("");
                      }}
                    >
                      Cancel option
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="outline-new"
                  type="button"
                  disabled={!property.name.trim()}
                  onClick={() => setAdding(true)}
                >
                  <Plus size={16} />
                  {multi ? "Add another hotel" : "Compare hotels"}
                </button>
              )}
              {multi &&
                !active.booking &&
                !original?.bookings.some((b) => b.activityId === active.activityId) && (
                  <button
                    type="button"
                    className="activity-link"
                    onClick={() => {
                      drafts.current.set(active.activityId, active);
                      setOptions(options.filter((o) => o !== active));
                      select(0);
                      if (chosen === active.activityId) choose(undefined);
                      dirty();
                    }}
                  >
                    Remove {property.name} from comparison
                  </button>
                )}
              <details>
                <summary>Arrival, departure & stay notes</summary>
                <div className="extra">
                  {primary && (
                    <small>
                      {primary.property.name} · Hotel policy · In{" "}
                      {primary.property.policyIn ? formatTime(primary.property.policyIn) : "—"} · Out{" "}
                      {primary.property.policyOut ? formatTime(primary.property.policyOut) : "—"}
                    </small>
                  )}
                  <div className="fields">
                    <label>
                      Planned arrival
                      <input
                        type="time"
                        value={arrival ?? ""}
                        onChange={(e) => setArrival(e.target.value || undefined)}
                      />
                    </label>
                    <label>
                      Planned departure
                      <input
                        type="time"
                        value={departure ?? ""}
                        onChange={(e) => setDeparture(e.target.value || undefined)}
                      />
                    </label>
                  </div>
                  {primary && (
                    <div className="buttons">
                      <button
                        type="button"
                        className="outline-new"
                        disabled={!original || changed}
                        data-hint={!original || changed ? "Save the stay first" : undefined}
                        onClick={() =>
                          schedule(
                            dates.checkIn,
                            arrival || primary.property.policyIn || "15:00",
                            "check-in",
                            primary.property.name,
                          )
                        }
                      >
                        <CalendarPlus size={14} />
                        Schedule check-in
                      </button>
                      {dates.checkOut <= trip.endDate && (
                        <button
                          type="button"
                          className="outline-new"
                          disabled={!original || changed}
                          data-hint={!original || changed ? "Save the stay first" : undefined}
                          onClick={() =>
                            schedule(
                              dates.checkOut,
                              departure || primary.property.policyOut || "11:00",
                              "check-out",
                              primary.property.name,
                            )
                          }
                        >
                          <CalendarPlus size={14} />
                          Schedule checkout
                        </button>
                      )}
                    </div>
                  )}
                  <label>
                    Stay notes
                    <textarea rows={2} value={notes ?? ""} onChange={(e) => setNotes(e.target.value)} />
                  </label>
                </div>
              </details>
            </>
          )}
        </div>
        <footer>
          {!override && (
            <div className="panel-summary stay-impact" role="status">
              {validDates ? (
                <>
                  {original && !sameDates(original, dates) && <span>{dateRange(original)} → </span>}
                  {dateRange(dates)} · {stayStatus(stay)}
                  {multi && primary && " · " + primary.property.name}
                  {priceChanged && (
                    <div>
                      {property.name} · {quoteAmounts(beforePrice, beforePrice.dates).total} →{" "}
                      {price?.total ?? (active.quote ? "Check currency" : "Quote removed")}
                    </div>
                  )}
                  {multi && <div>Dates apply to all {options.length} hotels.</div>}
                  {original &&
                    !samePeople(original.travelerIds ?? trip.travelers.map((t) => t.id), guests) && (
                      <div>
                        Staying · {travelerNames(trip, guests, undefined, labels) || "Choose travelers"}
                      </div>
                    )}
                  {!!missing.length && <strong>No stay yet · {missing.join(" / ")}</strong>}
                  {stale
                    .filter(
                      (o) =>
                        /^[A-Z]{3}$/.test(o.currency) &&
                        o.quote!.dates.checkIn &&
                        o.quote!.dates.checkOut > o.quote!.dates.checkIn,
                    )
                    .map((o) => (
                      <strong key={o.activityId}>
                        Review {o.property.name} · Original quote for {dateRange(o.quote!.dates)} ·{" "}
                        {quoteAmounts(o.quote!, o.quote!.dates).total}
                      </strong>
                    ))}
                  {original?.bookings.map((b) => {
                    const name = hotels.find((a) => a.id === b.activityId)?.name;
                    const keeping = stay.bookings.some((row) => row.activityId === b.activityId);
                    return (
                      <strong
                        key={b.activityId}
                        className={
                          keeping &&
                          sameDates(b.reserved ?? original, dates) &&
                          stay.activityId === original.activityId &&
                          !!stay.comparing === !!original.comparing &&
                          stay.bookings.find((row) => row.activityId === b.activityId)?.reference ===
                            b.reference
                            ? "reservation-detail"
                            : undefined
                        }
                      >
                        {name} · {keeping ? "Reserved" : "Removing confirmation"} ·{" "}
                        {dateRange(b.reserved ?? original)}. Your booking won’t change.
                      </strong>
                    );
                  })}
                </>
              ) : (
                "Check the dates. Checkout must follow check-in and fall no later than " +
                formatDate(addDays(trip.endDate, 1)) +
                "."
              )}
            </div>
          )}
          {error && (
            <span role="alert" className="error">
              {error}
            </span>
          )}
          <button
            type="button"
            className="outline-new"
            disabled={busy}
            onClick={cancel}
            data-hint={editor.dirty ? "Discard unsaved changes" : undefined}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy || (!override && adding)}>
            {override ? "Save changes" : original ? "Save changes" : "Add stay"}
          </button>
        </footer>
      </form>
      {deleting && original && (
        <RemoveDialog
          name={
            original.comparing ? "stay" : (hotels.find((a) => a.id === original.activityId)?.name ?? "stay")
          }
          busy={busy}
          close={() => setDeleting(false)}
          remove={async () => {
            // The panel leaves the screen while this saves, so its question goes first.
            setDeleting(false);
            await save(deleteEntry(trip, original.id), original.checkIn).catch((e) => setError(e.message));
          }}
        >
          <p>{dateRange(original)}</p>
          {original.bookings.map((b) => (
            <strong key={b.activityId}>
              {hotels.find((a) => a.id === b.activityId)?.name} · {b.reference} · Your booking won’t be
              canceled.
            </strong>
          ))}
        </RemoveDialog>
      )}
    </>
  );
}
