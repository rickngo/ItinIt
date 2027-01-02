import {
  addDays,
  clockFields,
  type Leg,
  localEndpoint,
  passengers,
  sameName,
  samePeople,
  type SeparatePlans,
  staysInSeparatePlans,
  timeOverlaps,
  type TimeRange,
  type Transport,
  type TravelerId,
  type Trip,
} from "../model";
import { firstOf, lastOf } from "../sure";
import { connects, differs, type LegsApart, legsApart } from "./legsApart";
import { arrangePlans, planSeparately } from "./separatePlans";

const sameHours = (a: TimeRange, b: TimeRange) =>
  Date.parse(a.start.instant) === Date.parse(b.start.instant) &&
  Date.parse(a.end.instant) === Date.parse(b.end.instant);

const sharesLeg = (a: LegsApart) => (b: LegsApart) => [...a.ids].some((id) => b.ids.has(id));

function canLast(trip: Trip, time: TimeRange, current?: SeparatePlans) {
  const { date } = clockFields(time);
  const paths = new Set(current?.paths.map(({ id }) => id));
  return (
    date >= trip.startDate &&
    date <= trip.endDate &&
    localEndpoint(time.end).date <= addDays(trip.endDate, 1) &&
    trip.separatePlans.every((other) => other.id === current?.id || !timeOverlaps(other.time, time)) &&
    trip.visits.every((v) => !v.pathId || !paths.has(v.pathId) || staysInSeparatePlans({ time }, v))
  );
}

function regrouped({ paths }: SeparatePlans, groups: TravelerId[][]) {
  const traveling = new Set(groups.flat());
  const next = paths.map(({ travelerIds }) => travelerIds.filter((id) => !traveling.has(id)));
  const taken = new Set<number>();
  for (const group of groups) {
    const shared = paths.map(({ travelerIds }) => travelerIds.filter((id) => group.includes(id)).length);
    const open = shared.map((count, i) => (taken.has(i) ? 0 : count));
    const most = Math.max(...open);
    const host = most ? open.indexOf(most) : next.length;
    taken.add(host);
    next[host] = [...(next[host] ?? []), ...group];
  }
  return next;
}

const sameGroups = (a: TravelerId[][], b: TravelerId[][]) =>
  a.length === b.length && a.every((group) => b.some((other) => samePeople(group, other)));

function startPlans(trip: Trip, groups: TravelerId[][], time: TimeRange) {
  return groups.slice(1).reduce(
    (next, joining) =>
      planSeparately(next, {
        time,
        joining,
        forId: firstOf(joining),
        guests: [],
        action: "shared",
        keepBookings: true,
        choices: {},
      }),
    trip,
  );
}

export function followTransport(before: Trip, next: Trip): Trip {
  const old = legsApart(before);
  const now = legsApart(next);
  const made = ({ time }: LegsApart) =>
    time && before.separatePlans.find((separatePlans) => sameHours(separatePlans.time, time));
  let trip = next;
  for (const gone of old.filter((apart) => !now.some(sharesLeg(apart)))) {
    const paths = new Set(made(gone)?.paths.map(({ id }) => id));
    if (trip.visits.some(({ pathId }) => pathId && paths.has(pathId))) continue;
    trip = { ...trip, separatePlans: trip.separatePlans.filter(({ id }) => id !== made(gone)?.id) };
  }
  for (const { ids, groups, time } of now) {
    if (!time) continue;
    const was = old.find(sharesLeg({ ids, groups }));
    if (!was?.time) {
      if (canLast(trip, time)) trip = startPlans(trip, groups, time);
      continue;
    }
    const current = trip.separatePlans.find(({ id }) => id === made(was)?.id);
    if (!current || !canLast(trip, time, current)) continue;
    const people = sameGroups(was.groups, groups)
      ? current.paths.map(({ travelerIds }) => travelerIds)
      : regrouped(current, groups);
    trip = arrangePlans(trip, current.id, people, time);
  }
  return trip;
}

function partedLegs(theirs: Leg[], own: Leg[]) {
  const from = theirs.findIndex(({ route }) => sameName(route.from, firstOf(own).route.from));
  const to = theirs.findLastIndex(({ route }) => sameName(route.to, lastOf(own).route.to));
  return theirs.slice(Math.max(0, from), to < 0 ? undefined : to + 1);
}

function takeOwn(trip: Trip, own: Transport, person: TravelerId) {
  const among = ({ legs }: Transport) =>
    legs.filter((leg) => {
      const people = passengers(trip, leg);
      return people.length > 1 && people.includes(person);
    });
  const others = trip.transport.filter((transport) => transport.id !== own.id);
  const parted = others.flatMap((transport) => {
    const theirs = partedLegs(among(transport), own.legs);
    return theirs.length && differs(trip, theirs, own.legs) ? theirs : [];
  });
  if (!parted.length) return false;
  for (const leg of parted) leg.travelerIds = passengers(trip, leg).filter((id) => id !== person);
  for (const leg of own.legs) leg.travelerIds = [person];
  const start = firstOf(own.legs);
  if (parted.some(({ route }) => sameName(route.from, start.route.from))) return true;
  for (const transport of others) {
    const legs = among(transport);
    if (legs.length && connects(lastOf(legs), start)) for (const leg of legs) leg.travelerIds = [person];
  }
  return true;
}

function joinOnward(trip: Trip, own: Transport) {
  const alone = trip.transport.find(
    ({ id, legs }) =>
      id !== own.id && firstOf(legs).travelerIds?.length && connects(lastOf(own.legs), firstOf(legs)),
  );
  if (!alone) return;
  const onward = firstOf(alone.legs);
  const apart = legsApart(trip).find(({ ids }) => ids.has(onward.id));
  const together = trip.transport
    .flatMap(({ legs }) => legs)
    .some((leg) => leg !== onward && apart?.ids.has(leg.id) && sameName(leg.route.from, onward.route.from));
  if (apart && !together) for (const leg of own.legs) leg.travelerIds = onward.travelerIds;
}

export function separateOwn(trip: Trip, own: Transport, person: TravelerId) {
  if (trip.travelers.length > 1 && !takeOwn(trip, own, person)) joinOnward(trip, own);
}
