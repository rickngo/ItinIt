"use client";

import type { AccountId, TripId, ActivityId } from "@/lib/model";
import { useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { type ActivityInterest, loadActivityInterests, setActivityInterest } from "@/lib/cloud";
import { attempt } from "../ui/attempt";
import { joined, only, type Scope } from "@/lib/scope";
import { message } from "../ui/message";
import { hintDelayMs } from "../ui/windows/Hints";
import { useListener } from "../ui/hooks/useListener";
import { useTimer } from "../ui/hooks/useTimer";
import { useTooltip } from "../ui/hooks/useTooltip";

const nobody: ActivityInterest[] = [];

type ListenForInterest = (listener: (activities: Scope<ActivityId>, tripId?: TripId) => void) => () => void;

export function useActivityInterest(tripId: TripId, viewer: AccountId, listen: ListenForInterest) {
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
  const wanted = useRef<Scope<ActivityId>>(undefined);
  const asking = useRef<Scope<ActivityId>>(undefined);

  const drop = useCallback(() => {
    generation.current++;
    writeLock.current = false;
    asking.current = undefined;
    wanted.current = undefined;
    setWriting(false);
  }, []);
  const replace = (activities: Scope<ActivityId>, fresh: ActivityInterest[]) =>
    setState((previous) => {
      const kept =
        activities === "all" || previous?.scope !== scope
          ? []
          : previous.rows.filter((r) => !activities.has(r.activityId));
      return { scope, rows: kept.length + fresh.length ? [...kept, ...fresh] : nobody };
    });
  async function load(activities: Scope<ActivityId> = "all") {
    wanted.current = joined(wanted.current, activities);
    if (writeLock.current || asking.current) return;
    const request = ++generation.current;
    while (wanted.current) {
      const asked: Scope<ActivityId> = wanted.current;
      asking.current = asked;
      wanted.current = undefined;
      const answer = await loadActivityInterests(tripId, asked).then(
        (rows) => ({ rows }),
        (e: unknown) => ({ error: message(e, "Couldn’t load activity interest.") }),
      );
      if (request !== generation.current) return;
      if ("error" in answer) {
        const { error } = answer;
        setState((previous) => ({ scope, rows: previous?.scope === scope ? previous.rows : nobody, error }));
        wanted.current = joined(wanted.current, asked);
        break;
      }
      replace(asked, answer.rows);
    }
    asking.current = undefined;
  }
  const start = useEffectEvent(load);
  useEffect(() => {
    void start();
    const stop = listen((activities, trip = tripId) => {
      if (trip === tripId) void start(activities);
    });
    return () => {
      stop();
      drop();
    };
  }, [scope, tripId, listen, drop]);
  useListener("window", ["focus", "online"], () => void load());

  const rows = useMemo(() => (state?.scope === scope ? state.rows : nobody), [state, scope]);
  async function toggle(activityId: ActivityId) {
    if (writeLock.current || state?.scope !== scope) return;
    writeLock.current = true;
    setWriting(true);
    const request = ++generation.current;
    if (asking.current) wanted.current = joined(wanted.current, asking.current);
    asking.current = undefined;
    const others = rows.filter((r) => r.activityId !== activityId || r.userId !== viewer);
    const interested = others.length === rows.length;
    setState({ scope, rows: interested ? [...rows, { activityId, userId: viewer, name: "" }] : others });
    const current = () => request === generation.current;
    await attempt(
      async () => {
        const next = await setActivityInterest(tripId, activityId, interested);
        if (current()) replace(only(activityId), next);
      },
      {
        failed: (err) => {
          if (!current()) return;
          const error = message(err, "Couldn’t save activity interest.");
          setState({ scope, rows, error, unsaved: true });
        },
        done: () => {
          if (!current()) return;
          writeLock.current = false;
          setWriting(false);
          if (wanted.current) void load(wanted.current);
        },
      },
    );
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
export type Interest = ReturnType<typeof useActivityInterest>;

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
        className={"interest-button" + (name ? " compact" : " detail-action")}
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
}: {
  interest: Interest;
  activityId: ActivityId;
  name?: string;
  disabled: boolean;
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
        onToggle={() => void interest.toggle(activityId)}
      />
      {interest.error && <span role="alert">{interest.error}</span>}
    </div>
  );
}
