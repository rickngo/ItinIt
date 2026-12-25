"use client";

import type { VisitItem } from "@/lib/model";
import { Avatar, useTravelerPhotos } from "../../ui/marks/Avatar";
import type { AgendaState } from "../useAgenda";

export function visitInitials(agenda: AgendaState, item: VisitItem) {
  if (!agenda.overview || !(item.pathId || item.unusualAttendance) || !item.attendeeIds.length) return;
  return <Initials agenda={agenda} ids={item.attendeeIds} fit={3} />;
}

export function Initials({ agenda, ids, fit }: { agenda: AgendaState; ids: string[]; fit: number }) {
  const { labels, trip } = agenda;
  const photos = useTravelerPhotos();
  const shown = ids.length > fit ? Math.max(0, fit - 1) : ids.length;
  return (
    <>
      {ids.slice(0, shown).map((id) => (
        <Avatar
          key={id}
          small
          name={labels.get(id) ?? trip.travelers.find((t) => t.id === id)?.name}
          photo={photos.get(id)}
        />
      ))}
      {fit > 0 && shown < ids.length && (
        <span className="more-people" aria-hidden="true">
          +{ids.length - shown}
        </span>
      )}
    </>
  );
}
