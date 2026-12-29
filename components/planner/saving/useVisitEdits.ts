import { useState } from "react";
import { attempt } from "@/lib/attempt";
import { dateRange } from "@/lib/accommodation";
import { isFinal } from "@/lib/cloud";
import { commitmentName } from "@/lib/editQuestions";
import {
  agendaItems,
  endpointLabel,
  formatDate,
  formatTime,
  hoursLabel,
  type AgendaItem,
  type ItemDraft,
  type Journey,
  type PlacedActivity,
  type SavedMode,
  type StayItem,
  transportLeg,
  travelerNames,
  type Trip,
  validateTrip,
} from "@/lib/model";
import {
  applyItem,
  deleteEntry,
  deleteMode,
  keepQuickItem,
  moveEntry,
  moveSplit,
  personalEdit,
  resizeSplit,
  saveJourney,
  saveMode,
  shareOutside,
  startEntry,
} from "@/lib/planning";
import { useAgendaSettings } from "../../agenda/controls/AgendaSettings";
import type { Overlay } from "../dialogs/overlay";
import { quickItem } from "../../visits/quickItems";
import { type Retry, useNotices } from "../header/useNotices";
import type { PlannerTab } from "../usePlanner";
import type { TripSaves } from "./useTripSaves";
import { useVisitPanels, type VisitEditor } from "../panels/useVisitPanels";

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
  saves: { commitEdit, persist, repeated, settle },
  setResult,
  report,
  forget,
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
  forget: ReturnType<typeof useNotices>["forget"];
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
  const saveItem = async (
    item: ItemDraft,
    editor: VisitEditor,
    { adjust, shown }: { adjust?: () => void; shown?: (id: string) => void } = {},
  ) => {
    const { base, next } = repeated({
      base: editor.base,
      next: applyItem(editor.base, item, editor.travelerId ?? travelerId),
    });
    const previous = new Set(agendaItems(base).map((row) => row.id));
    const occurrence = agendaItems(next).find((row) => !previous.has(row.id));
    const reveal = () => {
      open(null);
      if (occurrence) showOnAgenda(occurrence);
      else shown?.(next.activities.at(-1)!.id);
    };
    const saved = await commitEdit(next, base, {
      editor,
      adjust,
      afterShown: reveal,
      theirs: () => panels.discard(editor),
    });
    if (!saved) return saved;
    panels.sent(editor);
    setResult(occurrence ? placement(occurrence) : item.title + " · Saved");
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
    const progress: { seen: boolean; dropped: boolean } = { seen: false, dropped: false };
    setKeeping(true);
    const keep = async () => {
      const saved = await commitEdit(next, base, {
        background: true,
        afterShown: () => {
          progress.seen = true;
          afterShown?.();
          reveal?.();
        },
        theirs: () => {
          progress.dropped = true;
          afterShown?.();
        },
      });
      if (!saved && progress.seen && !progress.dropped) reopen?.();
      if (saved) finish?.();
    };
    const failed = (e: unknown) => {
      if (!progress.seen) throw e;
      if (isFinal(e)) reopen?.();
      const retry: Retry = () =>
        keepChange(next, base, { name, reveal, saved: finish }).catch((again: unknown) =>
          report("change " + name, again, retry),
        );
      report("change " + name, e, retry);
    };
    await attempt(keep, { failed, done: () => setKeeping(false) });
  };
  const changeVisit = async (
    item: ItemDraft,
    base: Trip,
    { afterShown, reopen }: { afterShown?: () => void; reopen?: () => void } = {},
  ): Promise<void> => {
    const next = applyItem(base, item, travelerId);
    shareOutside(next, item.id);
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
    { afterShown, day, reopen }: { afterShown?: () => void; day?: string; reopen?: () => void } = {},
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
        if (moved && tab === "agenda") jump(day ?? after.date);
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
    const partsIn = (trip: Trip) =>
      trip.journeys.find((j) => j.id === id)?.legs.map((leg) => transportLeg(trip, leg)) ?? [];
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
    const subject = "remove/" + journey.id;
    const name = transportLeg(trip, journey.legs[0]!).label;
    forget(subject);
    try {
      const next = saveJourney(trip, journey, []);
      await settle(next, trip, { background: true, afterShown: () => panels.switchTo() });
    } catch (e) {
      report("remove " + name, e, () => removeJourney(journey), subject);
    }
  };
  const keepMode = async (mode: SavedMode, remove: boolean, base: Trip): Promise<Trip> => {
    const saved = await persist(remove ? deleteMode(base, mode.id) : saveMode(base, mode), false, base);
    return {
      ...base,
      modes: [...base.modes.filter((m) => m.id !== mode.id), ...saved.modes.filter((m) => m.id === mode.id)],
    };
  };
  const removeVisit = async (item: AgendaItem) => {
    const subject = "remove/" + item.id;
    forget(subject);
    try {
      await settle(deleteEntry(trip, item.id), trip, {
        background: true,
        afterShown: () => panels.switchTo(),
      });
    } catch (e) {
      report("remove " + commitmentName(item), e, () => removeVisit(item), subject);
    }
  };
  const addQuick = async (day: string, time?: string, name?: string, parentId?: string) => {
    const item = quickItem(day, time, name, parentId);
    if (!name) return show({ kind: "item", initial: item, fresh: true, base: trip });
    const add = async () => {
      const { next } = repeated({ base: trip, next: applyItem(trip, item, travelerId) });
      const placed = agendaItems(next).find((row) => !entries.some((old) => old.id === row.id))!;
      const applied = await commitEdit(next, trip, {
        adjust: () => adjust(item),
        background: true,
        afterShown: () => {
          if (!time && !agenda.anytime) agenda.change({ anytime: true });
        },
      });
      if (applied) setResult(placement(placed), true);
    };
    await attempt(add, {
      failed: (e) => report("add " + name, e, () => addQuick(day, time, name, parentId)),
    });
  };
  const keepQuick = async (item: PlacedActivity) => {
    try {
      await keepChange(keepQuickItem(trip, item.activityId!), trip, {
        name: item.title,
        saved: () => setResult(item.title + " · Saved as activity", true),
      });
    } catch (e) {
      report("save " + item.title, e, () => keepQuick(item));
    }
  };
  const move = async (id: string, day: string, time?: string, parentId?: string, origin?: "drag") => {
    const planned = entries.find((item) => item.id === id);
    const name = planned
      ? commitmentName(planned)
      : (trip.activities.find((a) => a.id === id)?.name ?? "this");
    const subject = planned && "time/" + id;
    if (subject) forget(subject);
    let retry: Retry | undefined;
    const place = async () => {
      const { next } = repeated({
        base: trip,
        next: moveEntry(trip, id, { date: day, time, parentId, travelerId, share: true }),
      });
      validateTrip(next);
      if (!personalEdit(trip, next)) return;
      retry = () => move(id, day, time, parentId, origin);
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
    };
    await attempt(place, {
      failed: (e) => report((planned ? "move " : "schedule ") + name, e, retry, subject),
    });
  };
  const resize = async (id: string, edge: { start: string } | { end: string }) => {
    const item = entries.find((i) => i.id === id);
    if (!item) return;
    const subject = "time/" + id;
    forget(subject);
    let retry: Retry | undefined;
    const change = async () => {
      const next =
        "start" in edge ? startEntry(trip, id, edge.start) : applyItem(trip, { ...item, endTime: edge.end });
      shareOutside(next, id);
      validateTrip(next);
      retry = () => resize(id, edge);
      const saved = await commitEdit(next, trip, {
        adjust,
        background: true,
      });
      const placed = agendaItems(next).find((i) => i.id === id);
      const notice = attendanceNotice(item);
      if (saved && compact && placed?.time && "endTime" in placed)
        setResult(placed.title + " · " + hoursLabel(placed.time, placed.endTime!) + notice, true);
      else if (saved && notice) setResult(item.title + notice);
    };
    await attempt(change, {
      failed: (e) => report("change " + commitmentName(item), e, retry, subject),
    });
  };
  const changePlans = async (
    change: (trip: Trip) => Trip,
    failed: string,
    saved?: () => void,
  ): Promise<void> => {
    let retry: Retry | undefined;
    const keep = async () => {
      const next = change(trip);
      validateTrip(next);
      if (!personalEdit(trip, next)) return;
      retry = () => changePlans(change, failed, saved);
      if (await commitEdit(next, trip, { background: true })) saved?.();
    };
    await attempt(keep, { failed: (e) => report(failed, e, retry) });
  };
  const resizePlans = (id: string, time: string, edge: "start" | "end") =>
    changePlans((trip) => resizeSplit(trip, id, time, edge), "change the separate plans");
  const movePlans = (id: string, day: string, time: string) =>
    changePlans(
      (trip) => moveSplit(trip, id, day, time),
      "move the separate plans",
      () => setResult("Separate plans · " + formatDate(day) + " · " + formatTime(time), true),
    );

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
    move,
    resize,
    resizePlans,
    movePlans,
  };
}
