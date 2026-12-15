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
  const [refreshKey, setRefreshKey] = useState(0);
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
  }, [ready, tripId, viewer, scope, prefix, cloudUser, refreshKey]);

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
    writing,
    refresh: () => setRefreshKey((key) => key + 1),
    disabled: !ready || writing || state?.scope !== scope,
    error: state?.scope === scope ? state.error : undefined,
  };
}

function InterestHeart({
  name,
  active,
  current = false,
}: {
  name: string;
  active: boolean;
  current?: boolean;
}) {
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
  return (
    <span
      className="interest-heart"
      data-current={current}
      data-active={active}
    >
      <Heart size={25} />
      <span>{initials}</span>
    </span>
  );
}

export function InterestButton({
  people,
  viewer,
  viewerName,
  name,
  disabled,
  onToggle,
  showCount,
}: {
  people: ActivityInterest[];
  viewer: string;
  viewerName: string;
  name?: string;
  disabled: boolean;
  onToggle: () => void;
  showCount?: boolean;
}) {
  const current = people.find((p) => p.userId === viewer);
  const others = people.filter((p) => p.userId !== viewer);
  const active = Boolean(current);
  const names = people.map((person) => person.userId === viewer ? "You" : person.name);
  const description = names.length ? "Interested: " + names.join(", ") : undefined;
  return (
    <button
      type="button"
      className={"interest-button" + (name ? " compact" : "")}
      aria-label={name ? "Interested in " + name : "Interested"}
      aria-pressed={active}
      aria-description={description}
      title={description ?? "Mark as interested"}
      disabled={disabled}
      onClick={onToggle}
    >
      {description ? (
        <span className="interest-stack" aria-hidden="true">
          <InterestHeart
            name={current?.name || viewerName}
            active={active}
            current
          />
          {others.slice(0, 2).map((person) => (
            <InterestHeart key={person.userId} name={person.name} active />
          ))}
          {others.length > 2 && (
            <span className="interest-extra">+{others.length - 2}</span>
          )}
        </span>
      ) : (
        <Heart size={17} aria-hidden="true" />
      )}
      {showCount && people.length}
      {!name && "Interested"}
    </button>
  );
}
