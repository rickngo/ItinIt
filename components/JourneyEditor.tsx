import { PausedDraftsRow } from "./PausedDrafts";
import { useItineraryNames } from "./ItineraryNames";
import { useId, useEffect, useRef, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { coverage } from "@/lib/accommodation";
import {
  differentTicketTime,
  elapsedTime,
  endpointLabel,
  localEndpoint,
  formatDate,
  samePeople,
  transportLeg,
  travelerNames,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { saveJourney } from "@/lib/planning";
import type { VisitEditor } from "./useVisitPanels";
import { blankLeg, changes, inspectLegs, openJourney, routeName, type LegDraft } from "./journeyDraft";
import LegFields from "./LegFields";
import ModeDialog from "./ModeDialog";

export default function JourneyEditor({
  editor,
  visible,
  busy,
  cancel,
  close,
  dirty,
  save,
  saveMode,
}: {
  editor: VisitEditor;
  visible: boolean;
  busy: boolean;
  cancel: () => void;
  close: () => void;
  dirty: (error?: string) => void;
  save: (next: Trip, day: string, id?: string) => Promise<void>;
  saveMode: (m: SavedActivity, remove: boolean) => Promise<void>;
}) {
  const labels = useItineraryNames();
  const { base: t, travelerId: person } = editor;
  const [initial] = useState(() => openJourney(editor));
  const { original, presets } = initial;
  const [custom, setCustom] = useState(initial.custom);
  const [manage, setManage] = useState<{ index: number; mode?: SavedActivity }>();
  const [legs, setLegs] = useState(initial.draft);
  const [removed, remember] = useState<{ index: number; leg: LegDraft }[]>([]);
  const errorId = useId();
  const [error, fail] = useState("");
  const [attempted, attempt] = useState(false);
  const [removing, remove] = useState(false);
  const [confirming, confirm] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const checks = inspectLegs(t, legs, person);
  const first = checks[0];
  const everyone = t.travelers.map((p) => p.id);
  const summary = changes(original ? initial.legs : [], legs);
  const passengerChanges = new Set<string>();
  for (const { plan, index } of checks) {
    const previous = original?.legs.find((l) => l.id === plan.id);
    if (!samePeople(plan.travelerIds ?? everyone, previous?.travelerIds ?? everyone)) {
      passengerChanges.add(plan.id);
      summary.push(
        routeName(legs[index]) +
          " · " +
          (plan.travelerIds ? travelerNames(t, plan.travelerIds, undefined, labels) || "No passengers" : "Everyone"),
      );
    }
  }
  const invalid = checks.find((c) => c.error);
  const problem =
    invalid && (attempted || !invalid.error.startsWith("Enter both the departure"))
      ? (legs.length > 1 ? routeName(legs[invalid.index]) + " · " : "") + invalid.error
      : "";
  const last = checks.at(-1)!;
  const total =
    legs.length > 1 &&
    checks.every((c) => c.time && !c.error) &&
    elapsedTime(first.time!.start, last.time!.end);
  const protectedLegs =
    original?.legs.flatMap((link, i) => {
      const leg = transportLeg(t, link);
      if (!leg.booking) return [];
      const current = legs.find((l) => l.id === link.id);
      if (
        !removing &&
        !passengerChanges.has(link.id) &&
        current &&
        !changes([initial.legs[i]], [{ ...current, notes: initial.legs[i].notes }]).length
      )
        return [];
      return [
        [
          leg.label,
          leg.booking.reference,
          leg.ticket && endpointLabel(leg.ticket.start) + " – " + endpointLabel(leg.ticket.end),
          !current || !current.booked || removing ? "Remove confirmation from plan" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ];
    }) ?? [];
  const needsReview = removing || protectedLegs.length > 0;
  const outstanding = original?.legs.flatMap(link => {
    const { booking, ticket, departure, arrival, label } = transportLeg(t, link);
    if (!booking || !ticket || (departure && arrival && !differentTicketTime(ticket, {start: departure, end: arrival}))) return [];
    return [label + " · Booked for " + endpointLabel(ticket.start) + " – " + endpointLabel(ticket.end)];
  });
  const proposal = () => saveJourney(t, original, removing ? [] : checks.map((c) => c.plan));
  const nights: string[] = [];
  // Notes, route spelling and service details cannot change a night's coverage.
  const scheduleChanged =
    checks.some(({ time, plan }) => {
      const link = original?.legs.find((l) => l.id === plan.id);
      const before = link && transportLeg(t, link);
      return (
        passengerChanges.has(plan.id) ||
        time?.start.instant !== before?.departure?.instant ||
        time?.start.zone !== before?.departure?.zone ||
        time?.end.instant !== before?.arrival?.instant
      );
    }) || original?.legs.some((l) => !l.pending && !legs.some((next) => next.id === l.id));
  if (removing || (!invalid && scheduleChanged)) {
    try {
      const next = proposal();
      for (const who of t.travelers.length ? t.travelers : [undefined]) {
        const after = coverage(next, who?.id);
        for (const [i, night] of coverage(t, who?.id).entries()) {
          if (night.status !== after[i]?.status)
            nights.push(
              [who?.name, formatDate(night.day), night.status + " → " + after[i]?.status]
                .filter(Boolean)
                .join(" · "),
            );
        }
      }
    } catch {
      /* Submit reports the model's validation error. */
    }
  }
  useEffect(() => {
    if (!visible) return;
    const index = initial.draft.findIndex((leg) => leg.id === editor.journeyTimeLeg);
    const departure = form.current
      ?.querySelectorAll("fieldset")[index]
      ?.querySelector<HTMLInputElement>('[aria-label="Departure time"]');
    (departure ?? form.current?.querySelector("select"))?.focus();
    if (!departure || index === 0) return;
    // The workspace header can wrap when the editor opens, shrinking the scroll area.
    const frame = requestAnimationFrame(() => departure.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [visible, initial, editor.journeyTimeLeg]);
  useEffect(() => {
    if (editor.dirty && editor.journeyError !== (error || problem)) dirty(error || problem);
  }, [editor.dirty, editor.journeyError, error, problem, dirty]);
  function change(next: LegDraft[]) {
    form.current
      ?.querySelectorAll('[aria-describedby="' + errorId + '"]')
      .forEach((el) => el.removeAttribute("aria-describedby"));
    setLegs(next);
    dirty();
    fail("");
    confirm(false);
    remove(false);
  }
  function update(index: number, patch: Partial<LegDraft>) {
    change(legs.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }
  async function submit() {
    attempt(true);
    if (!removing && invalid) {
      const fieldset = form.current?.querySelectorAll("fieldset")[invalid.index];
      const l = legs[invalid.index];
      const selector =
        !l.from.trim() || !l.to.trim() || invalid.error.includes("airport code")
          ? "input[placeholder]"
          : invalid.error.includes("date") && !invalid.error.includes("times")
            ? 'input[type="date"]'
            : invalid.error.includes("valid local time zone")
              ? '[role="combobox"]'
              : invalid.error.includes("passenger")
                ? ".journey-passengers summary"
                : invalid.error.includes("walking")
                  ? 'input[type="number"]'
                  : 'input[type="time"]';
      const inputs = fieldset?.querySelectorAll<HTMLElement>(selector);
      const empty = Array.from(inputs ?? []).find((el) => !(el as HTMLInputElement).value);
      const arrival =
        invalid.error.includes("arrival date") || invalid.error.startsWith("The arrival or end");
      const target = empty ?? inputs?.[arrival ? 1 : 0] ?? inputs?.[0];
      const details = target?.closest("details");
      if (details) details.open = true;
      requestAnimationFrame(() => {
        target?.setAttribute("aria-describedby", errorId);
        target?.focus();
      });
      return;
    }
    try {
      const next = proposal();
      if (needsReview && !confirming) {
        confirm(true);
        return;
      }
      await save(
        next,
        removing ? editor.initial.date! : legs[0].start.date,
        removing ? undefined : checks.find((c) => c.time)?.plan.id,
      );
    } catch (e) {
      fail((e as Error).message);
      dirty((e as Error).message);
    }
  }
  return (
    <>
      <header className="panel-heading">
        <h2>{original ? "Edit journey" : "Add journey"}</h2>
        {original && (
          <button
            className="icon"
            disabled={busy}
            aria-label="Delete journey"
            onClick={() => {
              remove(true);
              confirm(true);
              fail("");
            }}
          >
            <Trash2 size={16} />
          </button>
        )}
        <button className="icon" disabled={busy} aria-label="Close panel" title={editor.dirty ? "Keep draft and close" : "Close panel"} onClick={close}>
          <X size={17} />
        </button>
      </header>
      <PausedDraftsRow />
      <form
        ref={form}
        noValidate
        className="form journey-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="journey-scroll">
          {legs.map((l, i) => {
            const link = original?.legs.find((link) => link.id === l.id);
            const reserved = link?.reservedRoute;
            const ids = checks[i].plan.travelerIds;
            const passengers = ids ?? everyone;
            return (
              <LegFields
                key={l.id}
                passengers={
                  t.travelers.length > 1 && (
                    <details className="journey-passengers">
                      <summary>
                        Passengers · {ids ? travelerNames(t, ids, undefined, labels) || "Choose travelers" : "Everyone"}
                      </summary>
                      <div className="buttons">
                        <button
                          type="button"
                          aria-pressed={!ids}
                          onClick={() => update(i, { passengers: null })}
                        >
                          Everyone
                        </button>
                        {t.travelers.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            aria-pressed={passengers.includes(p.id)}
                            onClick={() => {
                              const selected = passengers.includes(p.id)
                                ? passengers.filter((id) => id !== p.id)
                                : passengers.concat(p.id);
                              update(i, {
                                passengers: selected.length === everyone.length ? null : selected,
                              });
                            }}
                          >
                            {labels.get(p.id) ?? p.name}
                          </button>
                        ))}
                      </div>
                    </details>
                  )
                }
                l={l}
                index={i}
                multiple={legs.length > 1}
                update={(patch) => update(i, patch)}
                remove={() => {
                  remember([...removed, { leg: l, index: i }]);
                  change(legs.filter((other) => other.id !== l.id));
                }}
                presets={presets}
                custom={custom}
                manage={(mode) => setManage({ index: i, mode })}
                zone={t.timeZone}
                time={checks[i].time}
                connection={checks[i].connection}
                ticket={link && transportLeg(t, link).ticket}
                reservedRoute={
                  reserved && (l.from !== reserved.from || l.to !== reserved.to)
                    ? reserved.from + " → " + reserved.to
                    : undefined
                }
              />
            );
          })}
          {!!removed.length && (
            <button
              type="button"
              className="activity-link journey-connect"
              onClick={() => {
                const restore = removed.at(-1)!;
                const next = legs.slice();
                next.splice(restore.index, 0, restore.leg);
                remember(removed.slice(0, -1));
                change(next);
              }}
            >
              Restore leg · {routeName(removed.at(-1)!.leg)}
            </button>
          )}
          <button
            type="button"
            className="activity-link journey-connect"
            onClick={() => {
              const l = legs.at(-1)!;
              const end = last.time && localEndpoint(last.time.end);
              const next = blankLeg(l.mode, end?.date ?? l.end.date, end?.zone ?? l.end.zone, {
                from: l.to,
                to: "",
              });
              next.passengers = l.passengers;
              change([...legs, next]);
              requestAnimationFrame(() =>
                form.current?.querySelector<HTMLSelectElement>("fieldset:last-of-type select")?.focus(),
              );
            }}
          >
            <Plus size={15} /> Add connection
          </button>
        </div>
        <footer>
          <div className="journey-review" role="status">
            {removing ? (
              <strong>Delete {legs.map(routeName).join(", ")} from this itinerary?</strong>
            ) : (
              <>
                {checks.map(
                  ({ connection, index }) =>
                    connection && (
                      <strong key={index}>
                        {legs[index].from} · {connection}
                      </strong>
                    ),
                )}
                {total && <strong>Total journey · {total}</strong>}
                {summary.map((text, i) => (
                  <div key={i}>{text}</div>
                ))}
              </>
            )}
            {nights.map((text, i) => (
              <div key={i}>{text}</div>
            ))}
            {!confirming && outstanding?.map((text, i) => <strong key={i} className="booking-warning">{text}</strong>)}
            {confirming && !!protectedLegs.length && (
              <>
                <b>Check the original booking</b>
                {protectedLegs.map((text, i) => (
                  <div key={i}>{text}</div>
                ))}
              </>
            )}
          </div>
          {confirming && !!protectedLegs.length && (
            <strong className="journey-warning">Changing this plan won’t change your reservation.</strong>
          )}
          {(error || (!removing && problem)) && (
            <div id={errorId} role="alert" className="error">
              {error || problem}
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            title={!confirming && editor.dirty ? "Discard unsaved changes" : undefined}
            onClick={() => {
              if (!confirming) return cancel();
              confirm(false);
              remove(false);
            }}
          >
            {confirming ? "Back to editing" : "Cancel"}
          </button>
          <button disabled={busy} type="submit" className={removing ? "confirm-delete" : "primary"}>
            {removing
              ? "Confirm deletion"
              : confirming
                ? "Confirm booking edit"
                : original
                  ? "Save changes"
                  : "Add journey"}
          </button>
        </footer>
      </form>
      {manage && visible && (
        <ModeDialog
          mode={manage.mode}
          trip={t}
          busy={busy}
          close={() => setManage(undefined)}
          save={async (m, del) => {
            await saveMode(m, del);
            const mode = { ...m, name: m.name.trim() };
            setCustom([...custom.filter((a) => a.id !== m.id), ...(del ? [] : [mode])]);
            const replacement = del ? presets.find((p) => p.name === "Train")! : mode;
            change(
              legs.map((l, i) =>
                i === manage.index || l.mode.id === m.id ? { ...l, mode: replacement } : l,
              ),
            );
          }}
        />
      )}
    </>
  );
}
