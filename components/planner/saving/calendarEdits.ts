import { attempt } from "@/lib/attempt";
import { commitmentName } from "@/lib/editQuestions";
import {
  agendaItems,
  dateOf,
  formatDate,
  formatTime,
  hoursLabel,
  type PlacedActivity,
  type Trip,
  validateTrip,
  zoneOf,
} from "@/lib/model";
import {
  applyItem,
  keepQuickItem,
  moveEntry,
  moveSeparatePlans,
  personalEdit,
  resizeSeparatePlans,
  shareOutside,
  startEntry,
} from "@/lib/planning";
import { quickItem } from "../../visits/quickItems";
import type { Retry } from "../header/useNotices";
import type { EditContext } from "./editContext";

/** What can be done on the calendar itself: adding, moving and resizing. */
export function calendarEdits({
  trip,
  items,
  names: { travelerId },
  page: { compact, jump },
  agenda,
  saves: { commitEdit, repeated },
  notices: { forget, report, setResult },
  openers: { adjust, edit, show },
  keepChange,
  words: { attendanceNotice, placement },
}: EditContext) {
  const addQuick = async (day: string, time?: string, name?: string, parentId?: string) => {
    const item = quickItem(day, time, name, parentId);
    if (!name) return show({ kind: "item", initial: item, fresh: true, base: trip });
    const add = async () => {
      const { next } = repeated({ base: trip, next: applyItem(trip, item, travelerId) });
      const placed = agendaItems(next).find((row) => !items.some((old) => old.id === row.id))!;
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
    const planned = items.find((item) => item.id === id);
    const name = planned
      ? commitmentName(planned)
      : (trip.activities.find((a) => a.id === id)?.name ?? "this");
    const subject = planned && "time/" + id;
    if (subject) forget(subject);
    let retry: Retry | undefined;
    const place = async () => {
      const { next } = repeated({
        base: trip,
        next: moveEntry(trip, id, {
          date: dateOf(day),
          zone: zoneOf(day),
          time,
          parentId,
          travelerId,
          share: true,
        }),
      });
      validateTrip(next);
      if (!personalEdit(trip, next)) return;
      retry = () => move(id, day, time, parentId, origin);
      const placed = agendaItems(next).find(
        (i) =>
          i.id === id || ("activityId" in i && i.activityId === id && !items.some((old) => old.id === i.id)),
      );
      const applied = await commitEdit(next, trip, {
        adjust: (visit) => {
          const original = items.find((item) => item.id === id);
          if (visit.kind === "leg" || (original?.kind === "visit" && original.holds)) return edit(id);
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
    const item = items.find((i) => i.id === id);
    if (!item || item.kind === "leg") return;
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
        adjust: (visit) => (visit.kind === "leg" ? edit(visit.id) : adjust(visit)),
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
    changePlans((trip) => resizeSeparatePlans(trip, id, time, edge), "change the separate plans");
  const movePlans = (id: string, day: string, time: string) =>
    changePlans(
      (trip) => moveSeparatePlans(trip, id, dateOf(day), time, zoneOf(day)),
      "move the separate plans",
      () => setResult("Separate plans · " + formatDate(dateOf(day)) + " · " + formatTime(time), true),
    );

  return { addQuick, keepQuick, move, resize, resizePlans, movePlans };
}
