"use client";

import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import {
  loadActivityInterests,
  setActivityInterest,
  type ActivityInterest,
} from "@/lib/cloud";

const deviceUser = "device";

export function useActivityInterest(
  tripId: string,
  cloudUser: string | undefined,
  ready: boolean,
) {
  const viewer = cloudUser ?? deviceUser;
  const scope = JSON.stringify([tripId, viewer]);
  const prefix = "itinit.interest." + encodeURIComponent(tripId) + ".";
  const [state, setState] = useState<{
    scope: string;
    rows: ActivityInterest[];
    error?: string;
  } | null>(null);
  const [writing, setWriting] = useState(false);
  const writeLock = useRef(false);
  const generation = useRef(0);

  function localRows(): ActivityInterest[] {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => ({
        activityId: key.slice(prefix.length),
        userId: deviceUser,
        name: "You",
      }));
  }

  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    async function refresh() {
      if (writeLock.current) return;
      const request = ++generation.current;
      try {
        const rows = cloudUser
          ? await loadActivityInterests(tripId)
          : localRows();
        if (mounted && request === generation.current)
          setState({ scope, rows });
      } catch (err) {
        if (mounted && request === generation.current) {
          setState((previous) => ({
            scope,
            rows: previous?.scope === scope ? previous.rows : [],
            error:
              err instanceof Error
                ? err.message
                : "Could not load activity interest.",
          }));
        }
      }
    }
    function storage(event: StorageEvent) {
      if (!cloudUser && (!event.key || event.key.startsWith(prefix)))
        void refresh();
    }
    void refresh();
    window.addEventListener("storage", storage);
    window.addEventListener("focus", refresh);
    return () => {
      mounted = false;
      ++generation.current;
      writeLock.current = false;
      setWriting(false);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", refresh);
    };
  }, [ready, tripId, viewer, scope, prefix, cloudUser]);

  const rows = state?.scope === scope ? state.rows : [];
  async function toggle(
    activityId: string,
    prepareCloud?: () => Promise<void>,
  ) {
    if (writeLock.current || !ready || state?.scope !== scope) return;
    writeLock.current = true;
    setWriting(true);
    const request = ++generation.current;
    try {
      let next: ActivityInterest[];
      if (cloudUser) {
        const interested = !rows.some(
          (r) => r.activityId === activityId && r.userId === viewer,
        );
        await prepareCloud?.();
        next = await setActivityInterest(tripId, activityId, interested);
      } else {
        const key = prefix + activityId;
        if (localStorage.getItem(key)) localStorage.removeItem(key);
        else localStorage.setItem(key, "1");
        next = localRows();
      }
      if (request === generation.current) setState({ scope, rows: next });
    } catch (err) {
      if (request === generation.current)
        setState({
          scope,
          rows,
          error:
            err instanceof Error
              ? err.message
              : "Could not save activity interest.",
        });
    } finally {
      if (request === generation.current) {
        writeLock.current = false;
        setWriting(false);
      }
    }
  }
  return {
    rows,
    viewer,
    toggle,
    disabled: !ready || writing || state?.scope !== scope,
    error: state?.scope === scope ? state.error : undefined,
  };
}

export function InterestBadges({
  people,
  viewer,
}: {
  people: ActivityInterest[];
  viewer: string;
}) {
  if (!people.length) return null;
  return (
    <span
      className="interest-badges"
      aria-label={
        "Interested: " +
        people.map((p) => (p.userId === viewer ? "You" : p.name)).join(", ")
      }
    >
      {people.slice(0, 3).map((person) => (
        <span
          className="interest-initials"
          key={person.userId}
          title={person.name}
        >
          {person.name
            .split(/\s+/u)
            .filter(Boolean)
            .slice(0, 2)
            .map((word) => Array.from(word)[0])
            .join("")
            .toLocaleUpperCase()}
        </span>
      ))}
      {people.length > 3 && (
        <span className="interest-extra">+{people.length - 3}</span>
      )}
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
  const active = people.some((p) => p.userId === viewer);
  return (
    <button
      type="button"
      className={"interest-button" + (name ? " compact" : "")}
      aria-label={name ? "Interested in " + name : "Interested"}
      aria-pressed={active}
      title={active ? "Clear your interest" : "Mark as interested"}
      disabled={disabled}
      onClick={onToggle}
    >
      <Heart
        size={15}
        aria-hidden="true"
        fill={active ? "currentColor" : "none"}
      />
      {!name && "Interested"}
    </button>
  );
}
