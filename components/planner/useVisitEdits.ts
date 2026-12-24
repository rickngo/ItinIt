import { dateRange } from "@/lib/accommodation";
import { commitmentName } from "@/lib/editQuestions";
import {
  agendaItems,
  endpointLabel,
  formatDate,
  formatTime,
  type AgendaItem,
  type ItemDraft,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { applyItem, moveEntry, resizeSplit, startEntry } from "@/lib/planning";
import { useAgendaSettings } from "../agenda/AgendaSettings";
import type { Overlay } from "./overlay";
import { useNotices } from "./useNotices";
import type { PlannerTab } from "./usePlanner";
import type { TripSaves } from "./useTripSaves";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

/** Changes to entries on the itinerary, from a form or by dragging and resizing. */
export function useVisitEdits({
  trip,
  entries,
  tab,
  travelerId,
  identity,
  labels,
  overlay,
  compact,
  agenda,
  panels,
  saves: { commitEdit },
  setResult,
  report,
  open,
  show,
  edit,
  jump,
  showOnAgenda,
}: {
  trip: Trip;
  entries: AgendaItem[];
  tab: PlannerTab;
  travelerId: string;
  identity?: string;
  labels: Map<string, string>;
  overlay: Overlay | null;
  compact: boolean;
  agenda: ReturnType<typeof useAgendaSettings>;
  panels: ReturnType<typeof useVisitPanels>;
  saves: TripSaves;
  setResult: (text: string, undoable?: boolean) => void;
  report: ReturnType<typeof useNotices>["report"];
  open: (overlay: Overlay | null) => void;
  show: (overlay: Overlay) => void;
  edit: (id: string) => void;
  jump: (day: string, entry?: string, region?: string) => void;
  showOnAgenda: (item: AgendaItem) => void;
}) {
  function bookingNotice(item: AgendaItem) {
    if (item.kind === "stay" && item.reservedStay) return " · Reserved for " + dateRange(item.reservedStay);
    const original = item.kind === "visit" ? item.mismatchedBookings[0]?.ticketTime : undefined;
    return original ? " · Reserved for " + endpointLabel(original.start) : "";
  }
  function attendanceNotice(item: AgendaItem) {
    if (item.kind !== "visit" || !item.unusualAttendance || !item.attendeeIds.length) return "";
    return " · Updated for " + travelerNames(trip, item.attendeeIds, identity, labels);
  }
  const saveItem = async (item: ItemDraft, editor?: VisitEditor) => {
    const base = editor?.base ?? (overlay?.kind === "item" ? overlay.base : trip);
    const next = applyItem(base, item, editor?.travelerId ?? travelerId);
    let occurrence: AgendaItem | undefined;
    if (item.date) {
      const previous = new Set(
        [...base.visits, ...base.dayIdeas, ...base.stays, ...base.blocks].map((row) => row.id),
      );
      occurrence = agendaItems(next).find((row) => row.id === item.id || !previous.has(row.id));
      if (tab !== "agenda" && item.category !== "activity" && item.category !== "food")
        occurrence = undefined;
    }
    const reveal = () => {
      open(null);
      if (occurrence) showOnAgenda(occurrence);
      else if (item.date) jump(item.date);
    };
    const saved = await commitEdit(next, base, {
      editorId: editor?.initial.id,
      editor,
      shown: editor && reveal,
      theirs: () => (editor ? panels.discard(editor) : open(null)),
    });
    if (!saved) return;
    if (editor) sentForm(editor);
    else reveal();
    if (occurrence)
      setResult(
        `${item.title} · ${formatDate(occurrence.date)}${
          occurrence.time
            ? " · " + formatTime(occurrence.time)
            : item.category === "hotel"
              ? " · Overnight stay"
              : " · Anytime"
        }` +
          bookingNotice(occurrence) +
          attendanceNotice(occurrence),
      );
  };
  /** A saved form is no longer needed. Leave whatever was opened since alone. */
  const sentForm = (editor: VisitEditor) => panels.discard({ ...editor, saving: true });
  const move = async (id: string, day: string, time?: string, blockId?: string, origin?: "drag") => {
    const planned = entries.find((item) => item.id === id);
    const name = planned
      ? commitmentName(planned)
      : (trip.activities.find((a) => a.id === id)?.name ?? "this");
    let retry: (() => void) | undefined;
    try {
      const next = moveEntry(trip, id, day, time, blockId, undefined, travelerId);
      retry = () => void move(id, day, time, blockId, origin);
      const placed = agendaItems(next).find(
        (i) =>
          i.id === id ||
          (i.kind !== "block" && i.activityId === id && !entries.some((old) => old.id === i.id)),
      );
      const applied = await commitEdit(next, trip, {
        adjust: (visit) => {
          const original = entries.find((item) => item.id === id);
          if (original?.kind === "block" || (original?.kind === "visit" && original.departure))
            return edit(id);
          const fromIdea = original?.kind === "idea";
          show({
            kind: "item",
            initial: { ...visit, id },
            fresh: !fromIdea && !trip.visits.some((v) => v.id === id),
            base: trip,
          });
        },
        background: true,
        shown: () => {
          if (placed?.kind === "idea" && !placed.blockId && !agenda.anytime) agenda.change({ anytime: true });
          if (origin !== "drag") jump(day, placed?.id);
        },
      });
      if (applied && placed)
        setResult(
          placed.title +
            " · " +
            formatDate(placed.date) +
            (placed.time ? " · " + formatTime(placed.time) : placed.kind === "idea" ? " · Anytime" : "") +
            bookingNotice(placed) +
            attendanceNotice(placed),
          true,
        );
    } catch (e) {
      report((planned ? "move " : "schedule ") + name, e, retry);
    }
  };
  const resize = async (id: string, edge: { start: string } | { end: string }) => {
    const item = entries.find((i) => i.id === id);
    if (!item) return;
    let retry: (() => void) | undefined;
    try {
      const next =
        "start" in edge ? startEntry(trip, id, edge.start) : applyItem(trip, { ...item, endTime: edge.end });
      retry = () => void resize(id, edge);
      const saved = await commitEdit(next, trip, {
        adjust: (visit) => show({ kind: "item", initial: visit, fresh: false, base: trip }),
        background: true,
      });
      const placed = agendaItems(next).find((i) => i.id === id);
      const notice = attendanceNotice(item);
      // Undo is always in view on desktop. A phone offers it with the news.
      if (saved && compact && placed?.time && "endTime" in placed)
        setResult(
          placed.title + " · " + formatTime(placed.time) + " – " + formatTime(placed.endTime!) + notice,
          true,
        );
      else if (saved && notice) setResult(item.title + notice);
    } catch (e) {
      report("change " + commitmentName(item), e, retry);
    }
  };
  const resizePlans = async (id: string, endTime: string) => {
    let retry: (() => void) | undefined;
    try {
      const next = resizeSplit(trip, id, endTime);
      retry = () => void resizePlans(id, endTime);
      await commitEdit(next, trip, { background: true });
    } catch (e) {
      report("change the separate plans", e, retry);
    }
  };

  return { saveItem, sentForm, move, resize, resizePlans };
}
