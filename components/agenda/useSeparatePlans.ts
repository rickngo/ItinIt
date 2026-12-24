import { useMemo, useState } from "react";
import {
  type AgendaItem,
  agendaItems,
  type Path,
  pathFor,
  type Split,
  timeOverlaps,
  type TravelClock,
  type Trip,
} from "@/lib/model";
import type { SplitSpan } from "./agendaLayout";
import type { AgendaOptions } from "./agendaProps";

export type OpenSplit = {
  id: string;
  day: string;
  /** Where the other plans open: beside the day, over its own right half, or in place of the plan itself. */
  side: "left" | "right" | "over" | "switch";
  /** How far it reaches over the days beside it. */
  width: number;
  /** Whether a switch wider than its day reaches over the day before. */
  back?: boolean;
};

/** One plan's visits in the period, with the parent activities around them. */
export function pathItems(trip: Trip, split: Split, path: Path, follows?: string, own?: TravelClock) {
  const during = new Set(trip.visits.filter((v) => timeOverlaps(split.time, v.time)).map((v) => v.id));
  const items = agendaItems(trip, path.travelerIds[0] ?? path.id, follows, own);
  const visits = items.filter((item) => item.kind === "visit" && !item.holds && during.has(item.id));
  const parents = new Set(visits.map((visit) => visit.kind === "visit" && visit.parentId));
  return [...items.filter((item) => item.kind === "visit" && item.holds && parents.has(item.id)), ...visits];
}

/** Whose plan each period of separate plans shows, and which period is open. */
export function useSeparatePlans(options: AgendaOptions, own: AgendaItem[], selecting = false) {
  const { onPublicGroup, overview, ownClock, publicGroups, travelerId, trip } = options;
  const { follows } = options.settings;
  // The choice belongs to the itinerary it was made on.
  const [viewed, setViewed] = useState<Record<string, string>>({});
  const [opened, openSplit] = useState<OpenSplit>();
  const key = (split: Split) => (travelerId ?? "") + "/" + split.id;

  const ownPath = (split: Split) => pathFor(split, travelerId ?? "") ?? split.paths[0]!;
  function shownPath(split: Split) {
    if (onPublicGroup) return split.paths[publicGroups?.[split.id] ?? 0]!;
    return split.paths.find((path) => path.id === viewed[key(split)]) ?? ownPath(split);
  }
  function showPath(split: Split, path?: Path) {
    if (onPublicGroup) return path && onPublicGroup(split.id, split.paths.indexOf(path));
    setViewed(({ [key(split)]: _, ...others }) => (path ? { ...others, [key(split)]: path.id } : others));
  }

  const { items, guests } = useMemo(() => {
    let items = own;
    const guests = new Set<string>();
    if (overview) return { items, guests };
    for (const split of trip.splits) {
      const path = split.paths.find((p) => p.id === viewed[(travelerId ?? "") + "/" + split.id]);
      if (!path || path === pathFor(split, travelerId ?? "")) continue;
      const theirs = pathItems(trip, split, path, follows, ownClock).filter((i) => i.kind === "visit");
      const ids = new Set(theirs.map((item) => item.id));
      const known = new Set(own.map((item) => item.id));
      const during = new Set(trip.visits.filter((v) => timeOverlaps(split.time, v.time)).map((v) => v.id));
      items = items.filter((item) => !during.has(item.id) || ids.has(item.id));
      for (const item of theirs)
        if (!known.has(item.id)) {
          guests.add(item.id);
          items = [...items, item];
        }
    }
    return { items, guests };
  }, [own, overview, trip, viewed, travelerId, follows, ownClock]);

  return {
    items,
    /** Visits of another plan, which can only be read here. */
    guests,
    shownPath,
    showPath,
    guestPlan: (split: Split) => !onPublicGroup && !overview && shownPath(split) !== ownPath(split),
    opened: selecting ? undefined : opened,
    isOpen: (span: SplitSpan) => !selecting && opened?.id === span.split.id && opened.day === span.day,
    openSplit,
  };
}
