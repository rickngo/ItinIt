import { useState } from "react";
import { dateRange } from "@/lib/accommodation";
import { TripAccessError } from "@/lib/cloud";
import { commitmentName } from "@/lib/editQuestions";
import {
  agendaItems,
  endpointLabel,
  formatDate,
  formatTime,
  type AgendaItem,
  type ItemDraft,
  type Journey,
  type PlacedActivity,
  journeyWith,
  type SavedActivity,
  type StayItem,
  transportLeg,
  travelerNames,
  type Trip,
} from "@/lib/model";
import {
  applyItem,
  deleteEntry,
  keepQuickItem,
  moveEntry,
  resizeSplit,
  saveJourney,
  saveMode,
  startEntry,
} from "@/lib/planning";
import { useAgendaSettings } from "../agenda/AgendaSettings";
import type { Overlay } from "./overlay";
import { quickItem } from "../visits/quickItems";
import { useNotices } from "./useNotices";
import type { PlannerTab } from "./usePlanner";
import type { TripSaves } from "./useTripSaves";
import { useVisitPanels, type VisitEditor } from "./useVisitPanels";

export function useVisitEdits({
  trip,
  entries,
  tab,
  travelerId,
  identity,
  labels,
  compact,
  agenda,
  panels,
  saves: { commitEdit, persist, settle },
  setResult,
  report,
  open,
  adjust,
  edit,
  show,
  jump,
  showOnAgenda,
}: {
  trip: Trip;
  entries: AgendaItem[];
  tab: PlannerTab;
  travelerId: string;
  identity?: string;
  labels: Map<string, string>;
  compact: boolean;
  agenda: ReturnType<typeof useAgendaSettings>;
  panels: ReturnType<typeof useVisitPanels>;
  saves: TripSaves;
  setResult: (text: string, undoable?: boolean) => void;
  report: ReturnType<typeof useNotices>["report"];
  open: (overlay: Overlay | null) => void;
  adjust: (visit: ItemDraft) => void;
  edit: (id: string) => void;
  show: (editor: VisitEditor) => void;
  jump: (day: string, entry?: string, region?: string) => void;
  showOnAgenda: (item: AgendaItem) => void;
}) {
  const [keeping, setKeeping] = useState(false);
  function bookingNotice(item: AgendaItem) {
    if (item.kind === "stay" && item.reservedStay) return " · Reserved for " + dateRange(item.reservedStay);
    const original = item.kind === "visit" ? item.mismatchedBookings[0]?.ticketTime : undefined;
    return original ? " · Reserved for " + endpointLabel(original.start) : "";
  }
  function attendanceNotice(item: AgendaItem) {
    if (item.kind !== "visit" || !item.unusualAttendance || !item.attendeeIds.length) return "";
    return " · Updated for " + travelerNames(trip, item.attendeeIds, identity, labels);
  }
  const saveItem = async (item: ItemDraft, editor: VisitEditor, adjust?: () => void) => {
    const { base } = editor;
    const next = applyItem(base, item, editor.travelerId ?? travelerId);
    const previous = new Set([...base.visits, ...base.dayIdeas].map((row) => row.id));
    const occurrence = agendaItems(next).find((row) => row.kind !== "stay" && !previous.has(row.id));
    const reveal = () => {
      open(null);
      if (occurrence) showOnAgenda(occurrence);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust,
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return;
    sentForm(editor);
    if (occurrence) setResult(placement(occurrence));
  };
  const placement = (item: AgendaItem) =>
    commitmentName(item) +
    " · " +
    formatDate(item.date) +
    (item.time ? " · " + formatTime(item.time) : item.kind === "idea" ? " · Anytime" : "") +
    bookingNotice(item) +
    attendanceNotice(item);
  const keepChange = async (
    next: Trip,
    base: Trip,
    {
      name,
      afterShown,
      reveal,
      reopen,
      saved: finish,
    }: {
      name: string;
      afterShown?: () => void;
      reveal?: () => void;
      reopen?: () => void;
      saved?: () => void;
    },
  ): Promise<void> => {
    let seen = false;
    let dropped = false;
    setKeeping(true);
    try {
      const saved = await commitEdit(next, base, {
        background: true,
        afterShown: () => {
          seen = true;
          afterShown?.();
          reveal?.();
        },
        theirs: () => {
          dropped = true;
          afterShown?.();
        },
      });
      if (!saved && seen && !dropped) reopen?.();
      if (saved) finish?.();
    } catch (e) {
      if (!seen) throw e;
      if (e instanceof TripAccessError) reopen?.();
      report("change " + name, e, () => {
        void keepChange(next, base, { name, reveal, saved: finish }).catch((again) =>
          report("change " + name, again),
        );
      });
    } finally {
      setKeeping(false);
    }
  };
  const changeVisit = async (
    item: ItemDraft,
    base: Trip,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const next = applyItem(base, item, travelerId);
    const before = agendaItems(base).find((row) => row.id === item.id);
    const after = agendaItems(next).find((row) => row.id === item.id);
    const moved =
      !!after &&
      (after.date !== before?.date || after.time !== before.time || after.endTime !== before.endTime);
    await keepChange(next, base, {
      name: before ? commitmentName(before) : item.title,
      afterShown,
      reveal: () => {
        if (!moved || tab !== "agenda") return;
        if (after.kind === "idea" && !after.parentId && !agenda.anytime) agenda.change({ anytime: true });
        jump(after.date, after.id, after.kind === "idea" ? after.parentId : undefined);
      },
      reopen,
      saved: () => {
        if (after && (moved || attendanceNotice(after))) setResult(placement(after), moved);
      },
    });
  };
  const changeStay = async (
    next: Trip,
    base: Trip,
    id: string,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const stayIn = (trip: Trip) =>
      agendaItems(trip).find((row): row is StayItem => row.kind === "stay" && row.id === id)!;
    const before = stayIn(base);
    const after = stayIn(next);
    const moved = before.date !== after.date || before.endDate !== after.endDate;
    await keepChange(next, base, {
      name: before.title,
      afterShown,
      reveal: () => {
        if (moved && tab === "agenda") jump(after.date);
      },
      reopen,
      saved: () => {
        if (moved)
          setResult(
            after.title +
              " · " +
              dateRange({ checkIn: after.date, checkOut: after.endDate }) +
              bookingNotice(after),
            true,
          );
      },
    });
  };
  const changeJourney = async (
    next: Trip,
    base: Trip,
    id: string,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const partsIn = (trip: Trip) => journeyWith(trip, id)?.legs.map((leg) => transportLeg(trip, leg)) ?? [];
    const before = partsIn(base);
    const when = (part?: (typeof before)[number]) =>
      part && [part.date, part.departure?.instant, part.arrival?.instant].join();
    const moved = partsIn(next).find((part) => when(part) !== when(before.find((old) => old.id === part.id)));
    await keepChange(next, base, {
      name: before[0]!.label,
      afterShown,
      reveal: () => {
        if (moved && tab === "agenda") jump(moved.date, moved.departure && moved.id);
      },
      reopen,
      saved: () => {
        const placed = moved && agendaItems(next).find((row) => row.id === moved.id);
        if (moved) setResult(placed ? placement(placed) : moved.label + " · " + formatDate(moved.date), true);
      },
    });
  };
  const removeJourney = async (journey: Journey) => {
    try {
      const next = saveJourney(trip, journey, []);
      await settle(next, trip, { background: true, afterShown: () => panels.switchTo() });
    } catch (e) {
      report("remove " + transportLeg(trip, journey.legs[0]!).label, e, () => void removeJourney(journey));
    }
  };
  const keepMode = async (mode: SavedActivity, remove: boolean, base: Trip): Promise<Trip> => {
    const saved = await persist(remove ? deleteEntry(base, mode.id) : saveMode(base, mode), false, base);
    return {
      ...base,
      activities: [
        ...base.activities.filter((a) => a.id !== mode.id),
        ...saved.activities.filter((a) => a.id === mode.id),
      ],
    };
  };
  const removeVisit = async (item: AgendaItem) => {
    try {
      await settle(deleteEntry(trip, item.id), trip, {
        background: true,
        afterShown: () => panels.switchTo(),
      });
    } catch (e) {
      report("remove " + commitmentName(item), e, () => void removeVisit(item));
    }
  };
  const addQuick = async (day: string, time?: string, name?: string, parentId?: string) => {
    const item = quickItem(day, time, name, parentId);
    if (!name) return show({ kind: "item", initial: item, fresh: true, base: trip });
    try {
      const next = applyItem(trip, item, travelerId);
      const placed = agendaItems(next).find((row) => !entries.some((old) => old.id === row.id))!;
      const applied = await commitEdit(next, trip, {
        adjust: () => adjust(item),
        background: true,
        // The new card is already in view, so the calendar stays where it is.
        afterShown: () => {
          if (!time && !agenda.anytime) agenda.change({ anytime: true });
        },
      });
      if (applied) setResult(placement(placed), true);
    } catch (e) {
      report("add " + name, e, () => void addQuick(day, time, name, parentId));
    }
  };
  const keepQuick = async (item: PlacedActivity) => {
    try {
      await keepChange(keepQuickItem(trip, item.activityId), trip, {
        name: item.title,
        saved: () => setResult(item.title + " · Saved as activity", true),
      });
    } catch (e) {
      report("save " + item.title, e, () => void keepQuick(item));
    }
  };
  const sentForm = (editor: VisitEditor) => panels.discard({ ...editor, saving: true });
  const move = async (id: string, day: string, time?: string, parentId?: string, origin?: "drag") => {
    const planned = entries.find((item) => item.id === id);
    const name = planned
      ? commitmentName(planned)
      : (trip.activities.find((a) => a.id === id)?.name ?? "this");
    let retry: (() => void) | undefined;
    try {
      const next = moveEntry(trip, id, day, time, parentId, undefined, travelerId);
      retry = () => void move(id, day, time, parentId, origin);
      const placed = agendaItems(next).find(
        (i) => i.id === id || (i.activityId === id && !entries.some((old) => old.id === i.id)),
      );
      const applied = await commitEdit(next, trip, {
        adjust: (visit) => {
          const original = entries.find((item) => item.id === id);
          if (original?.kind === "visit" && (original.holds || original.departure)) return edit(id);
          adjust({ ...visit, id });
        },
        background: true,
        afterShown: () => {
          if (placed?.kind === "idea" && !placed.parentId && !agenda.anytime)
            agenda.change({ anytime: true });
          if (origin !== "drag") jump(day, placed?.id);
        },
      });
      if (applied && placed) setResult(placement(placed), true);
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
        adjust,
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

  return {
    keeping,
    addQuick,
    keepQuick,
    saveItem,
    keepChange,
    changeJourney,
    changeStay,
    changeVisit,
    keepMode,
    removeJourney,
    removeVisit,
    sentForm,
    move,
    resize,
    resizePlans,
  };
}
