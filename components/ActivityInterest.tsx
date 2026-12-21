"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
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
  active,
  current = false,
}: {
  active: boolean;
  current?: boolean;
}) {
  return (
    <span
      className="interest-heart"
      data-current={current}
      data-active={active}
    >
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
  const [open, setOpen] = useState(false);
  const current = people.find((p) => p.userId === viewer);
  const others = people.filter((p) => p.userId !== viewer);
  const active = Boolean(current);
  const hasInterest = people.length > 0;
  // The front heart is the viewer's toggle, including when it's outlined.
  const visibleOthers = others.slice(0, 3);
  const hiddenCount = others.length - visibleOthers.length;

  useLayoutEffect(() => {
    const anchor = button.current;
    const panel = tooltip.current;
    if (!open || !hasInterest || !anchor || !panel) return;

    const edge = 8;
    const { right, top, bottom } = anchor.getBoundingClientRect();
    const below = window.innerHeight - bottom - edge;
    const above = top - edge;
    panel.showPopover();
    const placeAbove = panel.offsetHeight > below && above > below;
    panel.style.maxHeight = Math.max(0, placeAbove ? above : below) + "px";
    panel.style.top = (placeAbove ? top - panel.offsetHeight : bottom) + "px";
    panel.style.left = Math.max(edge, Math.min(
      right - panel.offsetWidth,
      document.documentElement.clientWidth - panel.offsetWidth - edge,
    )) + "px";

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
    function dismissOnScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel?.contains(event.target)) setOpen(false);
    }
    function dismissOnResize() {
      setOpen(false);
    }
    window.addEventListener("keydown", dismissOnEscape, true);
    window.addEventListener("scroll", dismissOnScroll, true);
    window.addEventListener("resize", dismissOnResize);
    return () => {
      panel.hidePopover();
      panel.style.maxHeight = "";
      window.removeEventListener("keydown", dismissOnEscape, true);
      window.removeEventListener("scroll", dismissOnScroll, true);
      window.removeEventListener("resize", dismissOnResize);
    };
  }, [hasInterest, open, people.length]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={"interest-button" + (name ? " compact" : "")}
        aria-label={name ? "Interested in " + name : "Interested"}
        aria-pressed={active}
        aria-describedby={hasInterest ? tooltipId : undefined}
        title={hasInterest ? undefined : "Mark as interested"}
        disabled={disabled}
        onClick={onToggle}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if ((event.relatedTarget instanceof Node && tooltip.current?.contains(event.relatedTarget)) ||
              event.currentTarget.matches(":focus-visible")) return;
          setOpen(false);
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.matches(":hover") && !tooltip.current?.matches(":hover")) setOpen(false);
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
          <Heart size={17} aria-hidden="true" />
        )}
        {hiddenCount > 0 && <span className="interest-extra" aria-hidden="true">+{hiddenCount}</span>}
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
            if (!(event.relatedTarget instanceof Node && button.current?.contains(event.relatedTarget)) &&
                !button.current?.matches(":focus-visible")) setOpen(false);
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <strong>Interested</strong>
          <ul>
            {current && <li>You</li>}
            {others.map((person) => <li key={person.userId}>{person.name}</li>)}
          </ul>
        </div>
      )}
    </>
  );
}
