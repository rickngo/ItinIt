import { z } from "zod";
import { askedPlace, lastTrip } from "../address";
import { type TripId, hasUnknownZone, isId, TRIP_FORMAT, idKinds } from "../model";
import { salvageTrip } from "../planning";
import { noteProblem } from "../problems";
import { rpc } from "./client";
import {
  changedTrip,
  checked,
  type Closed,
  type CloudTrip,
  decodeCloudTrip,
  isOpened,
  membership,
  type ListedTrip,
  unopenedTrip,
  withLatest,
} from "./trips";
import { firstOf } from "../sure";

export type ClosedTrip = { id: TripId; title: string; reason: Closed };
export type TripList = { trips: ListedTrip[]; closed: ClosedTrip[] };
export const noTrips: TripList = { trips: [], closed: [] };

/** Which trips to ask about, and which of those to open. */
export type TripRequest = { only?: TripId[]; open?: TripId[] };

/** A trip that the page has already, in the same version. */
const unchanged = membership.extend({ id: idKinds.trip });
const workspace = membership.extend({ trip: z.unknown() });
const named = z.object({
  trip: z.looseObject({ id: idKinds.trip, title: z.string(), schemaVersion: z.unknown() }),
});

function salvageCloudTrip(value: unknown): CloudTrip | undefined {
  const row = workspace.safeParse(value).data;
  const salvaged = row && salvageTrip(row.trip);
  if (!salvaged) return;
  const { trip, plans } = salvaged;
  const cloudTrip: CloudTrip = { ...row, trip, trouble: { plans } };
  return checked(cloudTrip) ? cloudTrip : undefined;
}

function closedBecause(trip: z.infer<typeof named>["trip"]): Closed {
  if (typeof trip.schemaVersion === "number" && trip.schemaVersion > TRIP_FORMAT) return "app";
  return hasUnknownZone(trip) ? "browser" : "damaged";
}

const placeToOpen = () => askedPlace()?.trip ?? lastTrip();

/** The trip in the address, the last one, one that was just joined, or the first. */
export const openingTrip = <T extends ListedTrip>(trips: T[]) =>
  [askedPlace()?.trip, lastTrip()].flatMap((id) => trips.filter((c) => c.trip.id === id))[0] ??
  trips.find((c) => c.access.prompt || c.automatic) ??
  firstOf(trips);

/** The trip that an answer is about, on top of the version that the page has. */
function readAnswer(answer: unknown, known: (id: TripId) => CloudTrip | undefined): unknown {
  const newer = changedTrip.safeParse(answer).data;
  const older = newer && known(newer.id);
  if (older) return withLatest(older, newer);
  const same = unchanged.safeParse(answer).data;
  const shown = same && known(same.id);
  return shown ? { ...same, trip: shown.trip } : answer;
}

async function ask({ trips, closed }: TripList, { only, open }: TripRequest): Promise<TripList> {
  const opened = trips.filter(isOpened);
  const known = (id: TripId) => opened.find((c) => c.trip.id === id);
  // A damaged trip is shown without some of its plans, so it is always loaded whole.
  const whole = opened.filter((c) => !c.trouble);
  const damaged = [...opened.filter((c) => c.trouble).map((c) => c.trip), ...closed];
  const toOpen = open ?? [placeToOpen()].filter((id) => id !== undefined);
  const rows = await rpc("itinit_load_trips", z.array(z.unknown()), {
    p_known: Object.fromEntries(whole.map((c) => [c.trip.id, c.revision])),
    // An address can hold anything.
    p_open: [...toOpen, ...damaged.map((t) => t.id)].filter(isId),
    p_only: only?.filter(isId) ?? null,
  });
  const list: TripList = { trips: [], closed: [] };
  for (const answer of rows) {
    const unopened = unopenedTrip.safeParse(answer).data;
    if (unopened) {
      list.trips.push(unopened);
      continue;
    }
    const row = readAnswer(answer, known);
    try {
      list.trips.push(decodeCloudTrip(row));
    } catch (e) {
      const trip = named.safeParse(row).data?.trip;
      if (!trip) throw e;
      noteProblem("Trip " + trip.id, e);
      const reason = closedBecause(trip);
      const salvaged = reason === "damaged" ? salvageCloudTrip(row) : undefined;
      const kept = known(trip.id);
      if (salvaged) list.trips.push(salvaged);
      else if (kept) list.trips.push({ ...kept, trouble: { reason } });
      else list.closed.push({ id: trip.id, title: trip.title, reason });
    }
  }
  return list;
}

/** Never steps back behind a save, or a trip that was opened, while an older answer was on its way. */
export function laterOf(known: ListedTrip | undefined, row: ListedTrip) {
  if (!known) return row;
  if (isOpened(known) !== isOpened(row)) return isOpened(known) ? known : row;
  return known.revision > row.revision ? known : row;
}

function withAnswer({ trips, closed }: TripList, answer: TripList, asked: string[]): TripList {
  const found = new Map(answer.trips.map((c) => [c.trip.id, c]));
  const updated = trips.flatMap((c) => {
    if (!asked.includes(c.trip.id)) return [c];
    const row = found.get(c.trip.id);
    found.delete(c.trip.id);
    return row ? [laterOf(c, row)] : [];
  });
  return {
    trips: [...updated, ...found.values()],
    closed: [...closed.filter((t) => !asked.includes(t.id)), ...answer.closed],
  };
}

/** The planner always shows a trip, so one is opened when none is. */
async function withOneOpen(list: TripList): Promise<TripList> {
  if (!list.trips.length || list.trips.some(isOpened)) return list;
  const { id } = openingTrip(list.trips).trip;
  return withOneOpen(withAnswer(list, await ask(noTrips, { only: [id], open: [id] }), [id]));
}

/** The list can change while the answer is on its way, so it is read again after that. */
export async function loadTripList(current: () => TripList, request: TripRequest = {}): Promise<TripList> {
  const answer = await ask(current(), request);
  return withOneOpen(request.only ? withAnswer(current(), answer, request.only) : answer);
}
