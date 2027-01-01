import { expect, test } from "vitest";
import { agendaItems, type ItemDraft } from "../../lib/model";
import { sampleTrip } from "../../lib/sampleTrip";
import {
  changeVisitDraft,
  enteredVisit,
  openVisit,
  readVisit,
  visitBase,
  type VisitChange,
} from "../../components/visits/visitDraft";
import { idFor } from "../ids";

const [coffee] = agendaItems(sampleTrip).filter((item) => item.kind === "visit");
const idea: ItemDraft = {
  id: idFor("new"),
  title: " Harbor walk ",
  kind: "idea",
  category: "activity",
  location: "",
  notes: "",
  activityNotes: "",
  url: "",
  date: sampleTrip.startDate,
  time: null,
  endTime: null,
  booked: false,
};

function fill(initial: ItemDraft, changes: VisitChange[], isNew = false) {
  const start = { initial, trip: sampleTrip, isNew };
  const base = visitBase(start);
  const draft = changes.reduce(changeVisitDraft(base), openVisit(start));
  return { draft, read: readVisit(base, draft), visit: enteredVisit(base, draft) };
}

test("a form that was only opened has nothing to save, and any change does", () => {
  expect(fill(idea, []).draft.dirty).toBe(false);
  expect(fill(idea, [{ type: "day", day: sampleTrip.endDate }]).draft.dirty).toBe(true);
});

test("choosing Timed fills in usual times, and Anytime takes them away", () => {
  const timed = fill(idea, [{ type: "placement", placement: "timed" }]);
  expect(timed.visit).toMatchObject({ kind: "visit", title: "Harbor walk", time: "09:00" });
  const anytime = fill(idea, [
    { type: "placement", placement: "timed" },
    { type: "placement", placement: "anytime" },
  ]);
  expect(anytime.visit).toMatchObject({ kind: "idea", time: null, endTime: null });
});

test("a planned visit keeps its length when its start moves, until its end is chosen", () => {
  const planned = { ...coffee, time: "10:00", endTime: "11:30" };
  expect(fill(planned, [{ type: "start", start: "13:00" }]).visit).toMatchObject({
    time: "13:00",
    endTime: "14:30",
  });
  const chosen: VisitChange[] = [
    { type: "end", end: "12:00" },
    { type: "start", start: "10:30" },
  ];
  expect(fill(planned, chosen).visit).toMatchObject({ time: "10:30", endTime: "12:00" });
});

test("an end before the start is the next morning, and a late start stays on its evening", () => {
  const planned = { ...coffee, time: "22:00", endTime: "23:00" };
  expect(fill(planned, [{ type: "end", end: "01:00" }]).visit).toMatchObject({ endTime: "25:00" });
  const late: VisitChange[] = [
    { type: "start", start: "00:30" },
    { type: "late", late: true },
  ];
  expect(fill(planned, late).visit).toMatchObject({ date: coffee.date, time: "24:30", endTime: "25:30" });
});

test("a booking needs a time, and removing it forgets the confirmation", () => {
  const booked = fill(idea, [{ type: "booked", booked: true }]);
  expect(booked.visit).toMatchObject({ booked: true, time: "09:00" });
  const removed = fill({ ...coffee, booked: true, bookingReference: "TEST" }, [
    { type: "booked", booked: false },
  ]);
  expect(removed.visit).toMatchObject({ booked: false, bookingReference: undefined });
});

test("times on the ticket decide the plan's times", () => {
  const { draft, visit } = fill({ ...coffee, time: "10:00", endTime: "11:00" }, [
    { type: "ticket", open: true },
    {
      type: "ticketStart",
      start: { date: sampleTrip.startDate, time: "14:00", zone: sampleTrip.timeZone },
    },
    { type: "ticketEnd", end: { date: sampleTrip.startDate, time: "15:15", zone: sampleTrip.timeZone } },
  ]);
  expect(draft.item.booked).toBe(true);
  expect(visit).toMatchObject({ time: "14:00", endTime: "15:15", useTicketTime: true });
});

test("another day takes a visit out of its parent, and the same day keeps it", () => {
  const inside = { ...coffee, parentId: idFor("area") };
  const to = (day: string) => fill(inside, [{ type: "day", day }]).draft.item.parentId;
  expect(to(sampleTrip.endDate)).toBeUndefined();
  expect(to(coffee.date)).toBe(idFor("area"));
});

test("clearing the start of a visit without a booking leaves it for any time", () => {
  const planned = { ...coffee, time: "10:00", endTime: "11:00" };
  expect(fill(planned, [{ type: "start", start: "" }]).visit).toMatchObject({ kind: "idea", time: null });
});

test("the form names the field that needs another answer", () => {
  const planned = { ...coffee, time: "10:00", endTime: "11:00" };
  const reserved = { ...planned, booked: true };
  expect(fill(reserved, [{ type: "start", start: "" }]).visit).toMatchObject({ field: "time" });
  expect(fill(planned, [{ type: "end", end: "" }]).visit).toMatchObject({ field: "endTime" });
  expect(fill(planned, [{ type: "day", day: "2000-01-01" }]).visit).toMatchObject({ field: "date" });
});
