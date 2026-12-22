"use client";

import type { ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { addDays, formatDate, formatTime, localEndpoint } from "@/lib/model";
import type { TimeRange, Traveler } from "@/lib/model";
import { Dialog } from "./Dialog";
import type { SplitFormState } from "./useSplitForm";

/** Who takes part, as buttons to switch on and off. */
export function People({
  people,
  selected,
  fixed,
  self,
  onChange,
}: {
  people: Traveler[];
  selected: string[];
  fixed?: string;
  self?: string;
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="plan-people">
      {people.map((p) => {
        const checked = selected.includes(p.id);
        return (
          <button
            type="button"
            key={p.id}
            aria-pressed={checked}
            disabled={fixed === p.id}
            className="outline-new"
            onClick={() => onChange(checked ? selected.filter((id) => id !== p.id) : [...selected, p.id])}
          >
            {checked && <Check size={14} aria-hidden="true" />}
            {p.name}
            {p.id === self && p.name !== "You" ? " (you)" : ""}
          </button>
        );
      })}
    </div>
  );
}

export function GuestEntry({
  people,
  add,
  name,
  setName,
}: {
  people: Traveler[];
  add: (name: string) => void;
  name: string;
  setName: (name: string) => void;
}) {
  const duplicate = people.some((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  function submit() {
    if (!name.trim() || duplicate) return;
    add(name.trim());
    setName("");
  }
  return (
    <div>
      <div className="plan-add">
        <input
          aria-label="Traveler name"
          placeholder="Guest name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <button className="outline-new" type="button" disabled={!name.trim() || duplicate} onClick={submit}>
          <Plus size={16} /> Add traveler
        </button>
      </div>
      {duplicate ? (
        <small role="alert">That name is already on this trip.</small>
      ) : (
        name.trim() && <small>Press Enter or Add traveler to include this guest.</small>
      )}
    </div>
  );
}

export function periodLabel(time: TimeRange) {
  const start = localEndpoint(time.start);
  const end = localEndpoint(time.end);
  return (
    formatDate(start.date) +
    " · " +
    formatTime(start.time) +
    " – " +
    (start.date === end.date ? "" : formatDate(end.date) + " · ") +
    formatTime(end.time)
  );
}

/** The frame that every question about separate plans shares. */
export function PlanDialog({
  form,
  title,
  confirm,
  submit,
  disabled = false,
  cancel = form.onCancel,
  children,
}: {
  form: SplitFormState;
  title: string;
  confirm?: string;
  submit?: () => void;
  disabled?: boolean;
  cancel?: () => void;
  children: ReactNode;
}) {
  const { busy, error, mode, onCancel, pending, setError } = form;
  return (
    <Dialog
      key={mode}
      title={title}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="form plan-form"
        onChangeCapture={() => setError("")}
        onClickCapture={() => setError("")}
      >
        {children}
        <footer>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button type="button" disabled={busy} onClick={cancel}>
            {confirm ? "Cancel" : "Close"}
          </button>
          {confirm && (
            <button
              type="button"
              disabled={disabled || busy || Boolean(pending.trim())}
              className={mode === "remove" ? "danger" : "primary"}
              onClick={submit}
            >
              {busy ? "Saving…" : confirm}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  );
}

/** When the plans are separate. */
export function PeriodFields({ form }: { form: SplitFormState }) {
  const { end, mode, setEnd, setStart, start, time, trip } = form;
  return (
    <div className="plan-period">
      <label>
        Start date
        <input
          type="date"
          min={trip.startDate}
          max={trip.endDate}
          value={start.date}
          onChange={(e) => {
            const date = e.target.value;
            if (start.date === end.date || end.date < date) setEnd({ ...end, date });
            setStart({ ...start, date });
          }}
        />
      </label>
      <label>
        Start time
        <input
          type="time"
          value={start.time}
          onChange={(e) => setStart({ ...start, time: e.target.value })}
        />
      </label>
      {mode !== "move" && (
        <>
          <label>
            End date
            <input
              type="date"
              min={start.date}
              max={addDays(trip.endDate, 1)}
              value={end.date}
              onChange={(e) => setEnd({ ...end, date: e.target.value })}
            />
          </label>
          <label>
            End time
            <input type="time" value={end.time} onChange={(e) => setEnd({ ...end, time: e.target.value })} />
          </label>
          {!time && <small role="alert">Choose valid local times with the end after the start.</small>}
        </>
      )}
    </div>
  );
}
