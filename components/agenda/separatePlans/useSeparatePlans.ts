import { useMemo, useState } from "react";
import {
  type TravelerId,
  asId,
  type SeparatePlansId,
  type AgendaItem,
  agendaItems,
  type Path,
  pathFor,
  type SeparatePlans,
  timeOverlaps,
  type TravelClock,
  type Trip,
} from "@/lib/model";
import type { SeparatePlansSpan } from "../agendaLayout";
import type { AgendaOptions } from "../agendaProps";
import { firstOf, sure } from "@/lib/sure";

export type OpenSeparatePlans = {
  id: SeparatePlansId;
  day: string;
  side: "left" | "right" | "over" | "switch";
  width: number;
};

export const showsOpen = (opened: OpenSeparatePlans | undefined, span: SeparatePlansSpan) =>
  opened?.id === span.separatePlans.id && opened.day === span.day;

export function pathItems(
  trip: Trip,
  separatePlans: SeparatePlans,
  path: Path,
  follows?: TravelerId,
  own?: TravelClock,
) {
  const during = new Set<string>(
    trip.visits.filter((v) => timeOverlaps(separatePlans.time, v.time)).map((v) => v.id),
  );
  const items = agendaItems(trip, path.travelerIds[0] ?? asId(path.id), follows, own);
  const visits = items.filter((item) => item.kind === "visit" && !item.holds && during.has(item.id));
  const parents = new Set(visits.map((visit) => visit.kind === "visit" && visit.parentId));
  return [...items.filter((item) => item.kind === "visit" && item.holds && parents.has(item.id)), ...visits];
}

export function useSeparatePlans(options: AgendaOptions, own: AgendaItem[], selecting = false) {
  const { onPublicGroup, overview, ownClock, publicGroups, travelerId, trip } = options;
  const { follows, list } = options.settings;
  const [viewed, setViewed] = useState<Record<string, string>>({});
  const [opened, openSeparatePlans] = useState<OpenSeparatePlans>();
  const scope = `${list ? "list" : "grid"}/${travelerId ?? ""}/`;
  const key = (separatePlans: SeparatePlans) => scope + separatePlans.id;

  const ownPath = (separatePlans: SeparatePlans) =>
    pathFor(separatePlans, travelerId) ?? firstOf(separatePlans.paths);
  function shownPath(separatePlans: SeparatePlans) {
    if (onPublicGroup) return sure(separatePlans.paths[publicGroups?.[separatePlans.id] ?? 0]);
    return (
      separatePlans.paths.find((path) => path.id === viewed[key(separatePlans)]) ?? ownPath(separatePlans)
    );
  }
  function showPath(separatePlans: SeparatePlans, path?: Path) {
    if (onPublicGroup) return path && onPublicGroup(separatePlans.id, separatePlans.paths.indexOf(path));
    setViewed((shown) => {
      const next = { ...shown };
      if (path) next[key(separatePlans)] = path.id;
      else delete next[key(separatePlans)];
      return next;
    });
  }

  const { items, guests } = useMemo(() => {
    let items = own;
    const guests = new Set<string>();
    if (overview) return { items, guests };
    for (const separatePlans of trip.separatePlans) {
      const path = separatePlans.paths.find((p) => p.id === viewed[scope + separatePlans.id]);
      if (!path || path === pathFor(separatePlans, travelerId)) continue;
      const theirs = pathItems(trip, separatePlans, path, follows, ownClock).filter(
        (i) => i.kind === "visit",
      );
      const ids = new Set<string>(theirs.map((item) => item.id));
      const known = new Set<string>(own.map((item) => item.id));
      const during = new Set<string>(
        trip.visits.filter((v) => timeOverlaps(separatePlans.time, v.time)).map((v) => v.id),
      );
      items = items.filter((item) => !during.has(item.id) || ids.has(item.id));
      for (const item of theirs)
        if (!known.has(item.id)) {
          guests.add(item.id);
          items = [...items, item];
        }
    }
    return { items, guests };
  }, [own, overview, trip, viewed, scope, travelerId, follows, ownClock]);

  return {
    items,
    guests,
    shownPath,
    showPath,
    guestPlan: (separatePlans: SeparatePlans) =>
      !onPublicGroup && !overview && shownPath(separatePlans) !== ownPath(separatePlans),
    opened: selecting ? undefined : opened,
    openSeparatePlans,
  };
}
