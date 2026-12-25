"use client";

import { useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { type ActivityInterest, loadActivityInterests, setActivityInterest } from "@/lib/cloud";
import { message } from "../ui/message";
import { hintDelayMs } from "../ui/windows/Hints";
import { useListener } from "../ui/hooks/useListener";
import { useTimer } from "../ui/hooks/useTimer";
import { useTooltip } from "../ui/hooks/useTooltip";

export function useActivityInterest(tripId: string, viewer: string, signal: number) {
  const scope = JSON.stringify([tripId, viewer]);
  const [state, setState] = useState<{
    scope: string;
    rows: ActivityInterest[];
    error?: string;
    unsaved?: boolean;
  } | null>(null);
  const [writing, setWriting] = useState(false);
  const writeLock = useRef(false);
  const generation = useRef(0);

  const drop = useCallback(() => {
    generation.current++;
    writeLock.current = false;
    setWriting(false);
  }, []);
  async function load() {
    if (writeLock.current) return;
    const request = ++generation.current;
    try {
      const rows = await loadActivityInterests(tripId);
      if (request === generation.current) setState({ scope, rows });
    } catch (err) {
      if (request === generation.current)
        setState((previous) => ({
          scope,
          rows: previous?.scope === scope ? previous.rows : [],
          error: message(err, "Couldn’t load activity interest."),
        }));
    }
  }
  const start = useEffectEvent(load);
  useEffect(() => drop, [scope, drop]);
  useEffect(() => void start(), [scope, signal]);
  useListener("window", ["focus", "online"], () => void load());

  const rows = useMemo(() => (state?.scope === scope ? state.rows : []), [state, scope]);
  async function toggle(activityId: string) {
    if (writeLock.current || state?.scope !== scope) return;
    writeLock.current = true;
    setWriting(true);
    const request = ++generation.current;
    try {
      const others = rows.filter((r) => r.activityId !== activityId || r.userId !== viewer);
      const interested = others.length === rows.length;
      setState({ scope, rows: interested ? [...rows, { activityId, userId: viewer, name: "" }] : others });
      const next = await setActivityInterest(tripId, activityId, interested);
      if (request === generation.current) setState({ scope, rows: next });
    } catch (err) {
      if (request === generation.current)
        setState({
          scope,
          rows,
          error: message(err, "Couldn’t save activity interest."),
          unsaved: true,
        });
    } finally {
      if (request === generation.current) {
        writeLock.current = false;
        setWriting(false);
      }
    }
  }
  const byActivity = useMemo(() => {
    const groups = new Map<string, ActivityInterest[]>();
    for (const person of rows) {
      const group = groups.get(person.activityId);
      if (group) group.push(person);
      else groups.set(person.activityId, [person]);
    }
    return groups;
  }, [rows]);
  return {
    byActivity,
    viewer,
    toggle,
    writing,
    refresh: () => {
      drop();
      void load();
    },
    disabled: writing || state?.scope !== scope,
    error: state?.scope === scope ? state.error : undefined,
    unsaved: state?.scope === scope && state.unsaved,
  };
}

function InterestHeart({ active, current = false }: { active: boolean; current?: boolean }) {
  return (
    <span className="interest-heart" data-current={current} data-active={active}>
      <Heart size={23} />
    </span>
  );
}

export function InterestButton({
  people,
  viewer,
  name,
  disabled,
  onToggle,
}: {
  people: ActivityInterest[];
  viewer: string;
  name?: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const timer = useTimer();
  const [open, setOpen] = useState(false);
  const current = people.find((p) => p.userId === viewer);
  const others = people.filter((p) => p.userId !== viewer);
  const active = Boolean(current);
  const hasInterest = people.length > 0;
  const visibleOthers = others.slice(0, 3);
  const hiddenCount = others.length - visibleOthers.length;

  const wait = () => timer.start(() => setOpen(true), hintDelayMs);
  const close = () => {
    timer.stop();
    setOpen(false);
  };
  useTooltip(button, tooltip, open && hasInterest, close, "below", people.length);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={"interest-button" + (name ? " compact" : "")}
        aria-label={name ? "Interested in " + name : "Interested"}
        aria-pressed={active}
        aria-describedby={hasInterest ? tooltipId : undefined}
        data-hint={name && !hasInterest ? "Interested" : undefined}
        disabled={disabled}
        onClick={onToggle}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") wait();
        }}
        onPointerLeave={(event) => {
          if (
            (event.relatedTarget instanceof Node && tooltip.current?.contains(event.relatedTarget)) ||
            event.currentTarget.matches(":focus-visible")
          )
            return;
          close();
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) wait();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.matches(":hover") && !tooltip.current?.matches(":hover")) close();
        }}
      >
        {hasInterest ? (
          <span className="interest-stack" aria-hidden="true">
            <InterestHeart active={active} current />
            {visibleOthers.map((person) => (
              <InterestHeart key={person.userId} active />
            ))}
          </span>
        ) : (
          <Heart size={18} aria-hidden="true" />
        )}
        {hiddenCount > 0 && (
          <span className="interest-extra" aria-hidden="true">
            +{hiddenCount}
          </span>
        )}
        {!name && "Interested"}
      </button>
      {hasInterest && (
        <div
          ref={tooltip}
          id={tooltipId}
          popover="manual"
          role="tooltip"
          className="interest-tooltip"
          onPointerLeave={(event) => {
            if (
              !(event.relatedTarget instanceof Node && button.current?.contains(event.relatedTarget)) &&
              !button.current?.matches(":focus-visible")
            )
              close();
          }}
        >
          <strong>Interested</strong>
          <ul>
            {current && <li>You</li>}
            {others.map((person) => (
              <li key={person.userId}>{person.name}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function InterestGroup({
  interest,
  activityId,
  name,
  disabled,
  onToggle,
}: {
  interest: ReturnType<typeof useActivityInterest>;
  activityId: string;
  name?: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className="popup-interest"
      role="group"
      aria-label={name ? "Interest in " + name : "Activity interest"}
    >
      <InterestButton
        people={interest.byActivity.get(activityId) ?? []}
        viewer={interest.viewer}
        name={name}
        disabled={disabled || interest.disabled}
        onToggle={onToggle}
      />
      {interest.error && <span role="alert">{interest.error}</span>}
    </div>
  );
}
