"use client";

import type { VisitItem } from "@/lib/model";
import { PeopleMarks } from "../../travelers/PeopleMarks";
import type { AgendaState } from "../useAgenda";

export function visitInitials({ overview, trip }: AgendaState, item: VisitItem) {
  if (!overview || !(item.pathId || item.unusualAttendance) || !item.attendeeIds.length) return;
  return <PeopleMarks trip={trip} ids={item.attendeeIds} fit={3} />;
}
