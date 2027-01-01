import { useRef, useState } from "react";
import type {
  PlacedActivity,
  StayId,
  TransportId,
  ItemId,
  TripId,
  TravelerId,
  ActivityId,
  LegId,
  ItemDraft,
  Trip,
} from "@/lib/model";
import type { StayPlan, StayWindowName } from "../../stays/stayPlan";
import type { PlaceFillTarget } from "../../library/areaPrompt";
import type { LegDraft } from "../../transport/transportDraft";
import type { TransportWindowName } from "../../transport/useLegDraft";
import type { VisitWindowName } from "../../visits/VisitLines";

export type VisitEditor = {
  kind: "item";
  initial: ItemDraft;
  fresh: boolean;
  base: Trip;
  travelerId?: TravelerId;
  /** Who a new stay is for, when it fills a night on which only they have none. */
  guests?: TravelerId[];
  fromAgenda?: boolean;
  stayCandidates?: ActivityId[];
  dirty?: boolean;
  open?: VisitWindowName;
  stay?: { plan: StayPlan; open?: StayWindowName };
  transport?: { legs: LegDraft[]; legId?: LegId; open?: TransportWindowName };
  failed?: boolean;
  problem?: string;
  saving?: boolean;
  serial?: number;
};
type Clicked = { day: string; itemDate?: string | null };
export type PlacedTarget = {
  kind: "placed";
  id: PlacedActivity["id"];
  clicked?: Clicked;
  open?: VisitWindowName;
  unsaved?: ItemDraft;
  base?: Trip;
  serial?: number;
};
export type StayTarget = {
  kind: "stay";
  id: StayId;
  clicked?: Clicked;
  placeToStay?: ActivityId;
  open?: StayWindowName;
  unsaved?: StayPlan;
  base?: Trip;
  serial?: number;
};
export type TransportTarget = {
  kind: "transport";
  id: TransportId;
  clicked?: Clicked;
  legId?: LegId;
  open?: TransportWindowName;
  unsaved?: LegDraft[];
  base?: Trip;
  serial?: number;
};
export type DetailsTarget = {
  kind: "details";
  id: ActivityId;
  visits: boolean;
  focus?: "name" | "error" | PlaceFillTarget;
  serial?: number;
};
type Panel = PlacedTarget | StayTarget | TransportTarget | DetailsTarget | { kind: "visit"; id: ItemId };

export function openDay(panel: Panel | undefined, date?: string | null) {
  const clicked = panel && "clicked" in panel ? panel.clicked : undefined;
  return clicked && (!date || date === clicked.itemDate) ? clicked.day : date;
}

const saving = (panel: Panel): panel is PlacedTarget | StayTarget | TransportTarget =>
  ["placed", "stay", "transport"].includes(panel.kind);

export function useVisitPanels(tripId: TripId) {
  const [panel, select] = useState<Panel>();
  const [sessions, setSessions] = useState<VisitEditor[]>([]);
  const opened = useRef(0);
  const belongs = (s: VisitEditor, id: ItemId) => s.base.id === tripId && s.initial.id === id;
  const visible = sessions.filter((s) => s.base.id === tripId);
  const open = visible.filter((s) => !s.saving);
  const active = panel?.kind === "visit" ? open.find((s) => s.initial.id === panel.id) : undefined;
  const drafts = open.filter((s) => s.dirty);
  function switchTo(next?: Panel) {
    setSessions((all) => all.filter((s) => s.dirty || (next?.kind === "visit" && belongs(s, next.id))));
    select(
      next && (saving(next) || (next.kind === "details" && next.focus))
        ? { ...next, serial: ++opened.current }
        : next,
    );
  }
  function closeItem(id: ItemId | TransportId) {
    if (panel?.id === id) switchTo();
  }
  function settled() {
    select((now) => (now && saving(now) ? { ...now, unsaved: undefined, base: undefined } : now));
  }
  const draftOf = (editor: VisitEditor) =>
    drafts.find(
      (s) =>
        s.initial.id === editor.initial.id ||
        (editor.fresh &&
          s.fresh &&
          s.travelerId === editor.travelerId &&
          (editor.initial.category !== "stay" || s.initial.date === editor.initial.date) &&
          editor.initial.activityId &&
          editor.initial.activityId === s.initial.activityId),
    );
  function visit(editor: VisitEditor) {
    const id = editor.initial.id;
    const existing = draftOf(editor);
    if (existing) return switchTo({ kind: "visit", id: existing.initial.id });
    setSessions((all) => [...all.filter((s) => s.dirty), { ...editor, serial: ++opened.current }]);
    select({ kind: "visit", id });
  }
  function keep(editor: VisitEditor) {
    const kept = { ...editor, dirty: true, serial: ++opened.current };
    setSessions((all) => [...all, kept]);
    return kept;
  }
  const same = (s: VisitEditor, editor: VisitEditor) =>
    belongs(s, editor.initial.id) && s.serial === editor.serial;
  function update(editor: VisitEditor, changes: Partial<VisitEditor>) {
    setSessions((all) => all.map((s) => (same(s, editor) ? { ...s, ...changes, dirty: true } : s)));
  }
  const touch = (editor: VisitEditor) => update(editor, {});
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
  function sent(editor: VisitEditor) {
    setSessions((all) => all.filter((s) => !same(s, editor)));
  }
  function discard(editor: VisitEditor) {
    sent(editor);
    deselect(editor);
  }
  function send(editor: VisitEditor) {
    update(editor, { saving: true, failed: false, problem: undefined });
    deselect(editor);
  }
  function bringBack(editor: VisitEditor) {
    setSessions((all) => all.filter((s) => same(s, editor) || !belongs(s, editor.initial.id) || s.dirty));
    update(editor, { saving: false });
    select((current) => current ?? { kind: "visit", id: editor.initial.id });
  }
  function forget(id: TripId) {
    setSessions((all) => all.filter((s) => s.base.id !== id));
  }
  return {
    forget,
    panel,
    active,
    drafts,
    sessions,
    switchTo,
    closeItem,
    settled,
    draftOf,
    visit,
    keep,
    update,
    touch,
    revise,
    discard,
    send,
    sent,
    bringBack,
  };
}
