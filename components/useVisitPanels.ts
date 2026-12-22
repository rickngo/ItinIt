import { useRef, useState } from "react";
import type { Item, Trip } from "@/lib/model";

export type VisitEditor = {
  kind: "picker" | "item";
  initial: Item;
  fresh: boolean;
  base: Trip;
  travelerId?: string;
  fromAgenda?: boolean;
  journeyTimeLeg?: string;
  journeyDrop?: { legId?: string; day: string; time: string };
  journeyError?: string;
  stayCandidates?: string[];
  stayDates?: { checkIn: string; checkOut: string };
  dirty?: boolean;
  failed?: boolean;
  /** Remounts the form when a clean panel reopens on newer plans. */
  serial?: number;
};
type Panel =
  | { kind: "details"; id: string; visits: boolean; focus?: "name" | "error" }
  | { kind: "general" }
  | { kind: "visit"; id: string };

// Keep a changed form mounted when another row or tab is selected. Each form
// keeps the exact revision it opened against for conflict detection on save.
export function useVisitPanels(tripId: string) {
  const [panel, select] = useState<Panel>();
  const [sessions, setSessions] = useState<VisitEditor[]>([]);
  const opened = useRef(0);
  const belongs = (s: VisitEditor, id: string) => s.base.id === tripId && s.initial.id === id;
  const visible = sessions.filter((s) => s.base.id === tripId);
  const active =
    panel?.kind === "visit" ? visible.find((s) => s.initial.id === panel.id) : undefined;
  const drafts = visible.filter((s) => s.dirty);
  function switchTo(next?: Panel) {
    setSessions((all) =>
      all.filter((s) => s.dirty || (next?.kind === "visit" && belongs(s, next.id))),
    );
    select(next);
  }
  function visit(editor: VisitEditor) {
    const id = editor.initial.id;
    const existing = drafts.find(
      (s) =>
        s.initial.id === id ||
        (editor.fresh &&
          s.fresh &&
          s.travelerId === editor.travelerId &&
          (editor.initial.category !== "hotel" || s.initial.date === editor.initial.date) &&
          editor.initial.activityId &&
          editor.initial.activityId === s.initial.activityId),
    );
    if (existing) {
      if (editor.stayDates) update(existing, { stayDates: editor.stayDates });
      return switchTo({ kind: "visit", id: existing.initial.id });
    }
    setSessions((all) => [...all.filter((s) => s.dirty), { ...editor, serial: ++opened.current }]);
    select({ kind: "visit", id });
  }
  function update(editor: VisitEditor, changes: Partial<VisitEditor>) {
    setSessions((all) =>
      all.map((s) => (belongs(s, editor.initial.id) ? { ...s, ...changes, dirty: true } : s)),
    );
  }
  function discard(editor: VisitEditor) {
    setSessions((all) => all.filter((s) => !belongs(s, editor.initial.id)));
    select((current) =>
      current?.kind === "visit" && current.id === editor.initial.id ? undefined : current,
    );
  }
  // Drafts of a trip that is gone can never be saved.
  function forget(id: string) {
    setSessions((all) => all.filter((s) => s.base.id !== id));
  }
  return { forget, panel, active, drafts, sessions, switchTo, visit, update, discard };
}
