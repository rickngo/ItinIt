"use client";
import { RequiredLabel } from "./RequiredLabel";
import { useId, useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { blankItem } from "./Forms";
import {
  clockFields,
  formatDate,
  libraryItem,
  makeRange,
  reusableActivities,
  timeMinutes,
  zoneForClock,
  type Item,
  type Trip,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";

function clock(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

export default function ActivityPicker({
  trip,
  initial,
  busy,
  onSave,
  onDetails,
  onCancel,
}: {
  trip: Trip;
  initial: Item;
  busy: boolean;
  onSave: (item: Item) => Promise<void>;
  onDetails: (item: Item) => void;
  onCancel: () => void;
}) {
  const day = initial.date!;
  const [name, setName] = useState(initial.title);
  const [selected, select] = useState(initial.activityId);
  const [timed, setTimed] = useState(Boolean(initial.time));
  const [start, setStart] = useState(
    clock(timeMinutes(initial.time || "09:00") % 1440),
  );
  const [editedEnd, setEnd] = useState<string | null>(null);
  const [error, setError] = useState("");
  const hint = useId();
  const activities = [
    ...trip.activities.filter(
      (a) => a.kind === "activity" || a.kind === "food",
    ),
    ...reusableActivities(trip).filter(
      (a) => !trip.activities.some((b) => b.id === a.id),
    ),
  ];
  const query = name.trim().toLowerCase();
  const exact = activities.filter((a) => a.name.toLowerCase() === query);
  const match =
    activities.find((a) => a.id === selected) ||
    (exact.length === 1 ? exact[0] : undefined);
  const placed = new Set([
    ...trip.dayIdeas.map((idea) => idea.activityId),
    ...trip.visits.flatMap((visit) =>
      visit.plan.kind === "activity"
        ? [visit.plan.activityId]
        : visit.plan.candidateActivityIds,
    ),
  ]);
  const suggestions = activities
    .filter((a) => a.name.toLowerCase().includes(query))
    .sort((a, b) => Number(placed.has(a.id)) - Number(placed.has(b.id)))
    .slice(0, query ? 5 : 3);
  const offset = initial.time && timeMinutes(initial.time) >= 1440 ? 1440 : 0;
  const from = start && clock(timeMinutes(start) + offset);
  const zone = zoneForClock(trip, day, from || "09:00");
  const automatic = from
    ? clockFields(makeRange(day, from, null, zone, match?.suggestedDuration))
        .endTime
    : "";
  const end =
    editedEnd ?? (automatic ? clock(timeMinutes(automatic) % 1440) : "");
  const nextDay =
    timed &&
    start &&
    end &&
    (editedEnd === null
      ? timeMinutes(automatic) >= 1440 + offset
      : end < start);
  function draft(): Item {
    return {
      ...(match ? libraryItem(trip, match) : blankItem(day, null, "activity")),
      id: initial.id,
      title: match?.name || name.trim(),
      notes: "",
      date: day,
      kind: timed ? "visit" : "idea",
      time: timed ? from || null : null,
      endTime:
        timed && start && end
          ? editedEnd === null
            ? null
            : clock(timeMinutes(end) + offset + (end < start ? 1440 : 0))
          : null,
    };
  }
  return (
    <form
      className="form activity-picker"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !name.trim()) return;
        setError("");
        try {
          await onSave(draft());
        } catch (failure) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Couldn’t save this visit.",
          );
        }
      }}
    >
      <div className="panel-inputs">
      <label>
        <RequiredLabel>Activity</RequiredLabel>
        <input
          data-autofocus
          autoFocus
          required
          aria-describedby={hint}
          value={name}
          placeholder="Saved or new"
          onChange={(e) => {
            setName(e.target.value);
            select(undefined);
            setError("");
          }}
        />
      </label>
      <small id={hint}>
        {match
          ? "From your saved activities"
          : query && !exact.length
          ? "New activity · also saved to Activities"
          : exact.length > 1
          ? "Choose the saved activity you mean."
          : "From your activities"}
      </small>
      {/* Always the same height, so the fields below stay put while typing. */}
      {activities.length > 0 && (
        <div className="activity-suggestions picker-suggestions">
          {!match && suggestions.map((a) => (
            <button
              key={a.id}
              className="outline-new"
              type="button"
              onClick={() => {
                select(a.id);
                setName(a.name);
              }}
            >
              {a.name}
              {exact.length > 1 && (a.address || a.subRegion)
                ? " · " + (a.address || a.subRegion)
                : ""}
            </button>
          ))}
        </div>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={timed}
          onChange={(e) => setTimed(e.target.checked)}
        />
        Set a time
      </label>
      {timed && (
        <>
          <div className="fields">
            <label>
              <RequiredLabel>Start time</RequiredLabel>
              <input
                type="time"
                required
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setEnd(null);
                }}
              />
            </label>
            <label>
              <RequiredLabel>End time</RequiredLabel>
              <input
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          <small>
            {zoneName(zone)}
            {offset ? " · Starts after midnight" : ""}
            {nextDay ? " · Ends the following day" : ""}
          </small>
        </>
      )}
      <button
        type="button"
        className="detail-link"
        disabled={busy || (!match && exact.length > 1)}
        onClick={() => {
          const item = draft();
          onDetails({
            ...item,
            endTime: editedEnd === null && timed ? automatic : item.endTime,
          });
        }}
      >
        More options
      </button>
      </div>
      <footer>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button
          type="button"
          className="outline-new"
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="primary"
          disabled={busy || !query || (!match && exact.length > 1)}
        >
          {timed ? <CalendarDays size={16} /> : <Plus size={16} />}Add to{" "}
          {formatDate(day, { weekday: "long" })}
        </button>
      </footer>
    </form>
  );
}
