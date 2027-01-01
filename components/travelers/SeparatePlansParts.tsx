"use client";

import type { ReactNode } from "react";
import { Check, Plus } from "lucide-react";
import { type TravelerId, addDays, type Traveler } from "@/lib/model";
import { Dialog } from "../ui/windows/Dialog";
import type { Clock } from "./separatePlansDraft";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";

export function People({
  people,
  selected,
  fixed,
  self,
  onChange,
}: {
  people: Traveler[];
  selected: TravelerId[];
  fixed?: string;
  self?: TravelerId;
  onChange: (ids: TravelerId[]) => void;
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

export function GuestField({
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
          placeholder="Name"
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
        name.trim() && <small>Press Enter or Add traveler to include them.</small>
      )}
    </div>
  );
}

export function PlanDialog({
  form,
  title,
  confirm,
  submit,
  disabled = false,
  cancel,
  children,
}: {
  form: SeparatePlansFormState;
  title: string;
  confirm?: string;
  submit?: () => void;
  disabled?: boolean;
  cancel?: () => void;
  children: ReactNode;
}) {
  const { busy, fill, onCancel } = form;
  const { error, guestName, mode } = form.draft;
  const clearError = () => fill({ error: "" });
  return (
    <Dialog
      key={mode}
      title={title}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="form plan-form" onChangeCapture={clearError} onClickCapture={clearError}>
        {children}
        <footer>
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button className="outline-new" type="button" disabled={busy} onClick={cancel ?? onCancel}>
            {confirm ? "Cancel" : "Close"}
          </button>
          {confirm && (
            <button
              type="button"
              disabled={disabled || busy || Boolean(guestName.trim())}
              className={mode === "end" ? "danger confirm-delete" : "primary"}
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

export function PeriodFields({ form }: { form: SeparatePlansFormState }) {
  const { change, time, trip } = form;
  const { end, start } = form.draft;
  const setStart = (start: Clock) => change({ type: "start", start });
  const setEnd = (end: Clock) => change({ type: "end", end });
  return (
    <div className="plan-period">
      <label>
        Start date
        <input
          type="date"
          min={trip.startDate}
          max={trip.endDate}
          value={start.date}
          onChange={(e) => setStart({ ...start, date: e.target.value })}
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
    </div>
  );
}
