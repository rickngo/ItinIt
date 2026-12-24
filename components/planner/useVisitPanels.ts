import { useRef, useState } from "react";
import type { ItemDraft, Trip } from "@/lib/model";
import type { StayPlan, StayWindowName } from "../stays/stayPlan";
import type { LegDraft } from "../transport/journeyDraft";
import type { JourneyWindowName } from "../transport/useLegDraft";
import type { VisitWindowName } from "../visits/VisitLines";

export type VisitEditor = {
  kind: "item";
  initial: ItemDraft;
  fresh: boolean;
  base: Trip;
  travelerId?: string;
  fromAgenda?: boolean;
  stayCandidates?: string[];
  dirty?: boolean;
  /** The window that a new visit opens with. */
  open?: VisitWindowName;
  failed?: boolean;
  /** Sent and out of sight. The form stays mounted, so a failed save brings it back as it was. */
  saving?: boolean;
  /** Remounts the form when a clean panel reopens on newer plans. */
  serial?: number;
};
/** A visit or idea on the itinerary, which saves every change by itself. */
export type PlacedTarget = {
  kind: "placed";
  id: string;
  /** Opens with this window, and with values in it that were never saved. */
  open?: VisitWindowName;
  unsaved?: ItemDraft;
  /** The plan that those values were entered on, to notice what a friend changed since. */
  base?: Trip;
  serial?: number;
};
/** A stay on the itinerary, which saves every change by itself. */
export type StayTarget = {
  kind: "stay";
  id: string;
  /** The one of several hotels to look at. */
  hotel?: string;
  /** Opens with this window, and with values in it that were never saved. */
  open?: StayWindowName;
  unsaved?: StayPlan;
  /** The plan that those values were entered on. */
  base?: Trip;
  serial?: number;
};
/** Transport on the itinerary, which saves every change by itself. */
export type JourneyTarget = {
  kind: "journey";
  id: string;
  /** The one of several parts to look at. */
  part?: string;
  /** Opens with this window, and with values in it that were never saved. */
  open?: JourneyWindowName;
  unsaved?: LegDraft[];
  /** The plan that those values were entered on. */
  base?: Trip;
  serial?: number;
};
/** Something saved, with or without plans for it. */
export type DetailsTarget = {
  kind: "details";
  id: string;
  visits: boolean;
  focus?: "name" | "error";
};
type Panel =
  | PlacedTarget
  | StayTarget
  | JourneyTarget
  | DetailsTarget
  | { kind: "general" }
  | { kind: "visit"; id: string };

/** Something on the itinerary. Opening it again starts it afresh. */
const saving = (panel: Panel): panel is PlacedTarget | StayTarget | JourneyTarget =>
  ["placed", "stay", "journey"].includes(panel.kind);

// Keep a changed form mounted when another row or tab is selected. Each form
// keeps the exact revision it opened against for conflict detection on save.
export function useVisitPanels(tripId: string) {
  const [panel, select] = useState<Panel>();
  const [sessions, setSessions] = useState<VisitEditor[]>([]);
  const opened = useRef(0);
  const belongs = (s: VisitEditor, id: string) => s.base.id === tripId && s.initial.id === id;
  const visible = sessions.filter((s) => s.base.id === tripId);
  const open = visible.filter((s) => !s.saving);
  const active = panel?.kind === "visit" ? open.find((s) => s.initial.id === panel.id) : undefined;
  const drafts = open.filter((s) => s.dirty);
  function switchTo(next?: Panel) {
    setSessions((all) => all.filter((s) => s.dirty || (next?.kind === "visit" && belongs(s, next.id))));
    select(next && saving(next) ? { ...next, serial: ++opened.current } : next);
  }
  /** The values that a panel opened with are saved or given up. */
  function settled() {
    select((now) => (now && saving(now) ? { ...now, unsaved: undefined, base: undefined } : now));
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
    if (existing) return switchTo({ kind: "visit", id: existing.initial.id });
    setSessions((all) => [...all.filter((s) => s.dirty), { ...editor, serial: ++opened.current }]);
    select({ kind: "visit", id });
  }
  // The same visit can be opened again while its earlier form is saving.
  const same = (s: VisitEditor, editor: VisitEditor) =>
    belongs(s, editor.initial.id) && s.serial === editor.serial;
  function update(editor: VisitEditor, changes: Partial<VisitEditor>) {
    setSessions((all) => all.map((s) => (same(s, editor) ? { ...s, ...changes, dirty: true } : s)));
  }
  /** Fills in more of something new. */
  function revise(editor: VisitEditor, change: (draft: ItemDraft) => ItemDraft) {
    setSessions((all) =>
      all.map((s) => (same(s, editor) ? { ...s, initial: change(s.initial), dirty: true } : s)),
    );
  }
  function deselect(editor: VisitEditor) {
    select((current) =>
      current?.kind === "visit" && current.id === editor.initial.id ? undefined : current,
    );
  }
  function discard(editor: VisitEditor) {
    setSessions((all) => all.filter((s) => !same(s, editor)));
    // A form that was already out of sight leaves the open panel alone.
    if (!editor.saving) deselect(editor);
  }
  function send(editor: VisitEditor) {
    update(editor, { saving: true, failed: false });
    deselect(editor);
  }
  /** Shows a sent form again, unless another panel is open by now. Then it waits as a draft. */
  function bringBack(editor: VisitEditor) {
    setSessions((all) => all.filter((s) => same(s, editor) || !belongs(s, editor.initial.id) || s.dirty));
    update(editor, { saving: false });
    select((current) => current ?? { kind: "visit", id: editor.initial.id });
  }
  // Drafts of a trip that is gone can never be saved.
  function forget(id: string) {
    setSessions((all) => all.filter((s) => s.base.id !== id));
  }
  return {
    forget,
    panel,
    active,
    drafts,
    sessions,
    switchTo,
    settled,
    visit,
    update,
    revise,
    discard,
    send,
    bringBack,
  };
}
