import type { TripId } from "./model";
import { asId } from "./model/asId";
import { eraseStored, keepStored, readStored } from "./storage";

const sections = { agenda: "", activity: "/activities", stay: "/stays", transport: "/transport" };

export type TripSection = keyof typeof sections;
export type Place = { trip: TripId; section: TripSection };

const addressOf = ({ trip, section }: Place) => "/trips/" + encodeURIComponent(trip) + sections[section];

export function placeAt(path: string): Place | undefined {
  const [, trip, rest = ""] = /^\/trips\/([^/]+)(\/[^/]+)?\/?$/.exec(path) ?? [];
  const section = (Object.keys(sections) as TripSection[]).find((key) => sections[key] === rest);
  if (!trip || !section) return undefined;
  try {
    return { trip: asId(decodeURIComponent(trip)), section };
  } catch {
    return undefined;
  }
}

export const askedPlace = () => placeAt(window.location.pathname);

export const askedInvite = () => inviteAt(window.location.pathname);

const inviteAt = (path: string) => /^\/invite\/([a-f0-9]{64})\/?$/.exec(path)?.[1];

export const leaveAddress = () => window.history.replaceState(null, "", "/");

/**
 * Every place is on one page, so the planner writes the addresses without Next.js, which leaves Back to
 * an entry without a state alone. On its own entries it asks the server for the page they were made on,
 * and loads everything again when a refresh has brought the other one.
 */
export function setAddress(place: Place, replace = false) {
  const path = addressOf(place);
  const same = path === window.location.pathname;
  if (same && (!replace || window.history.state === null)) return;
  History.prototype[replace ? "replaceState" : "pushState"].call(window.history, null, "", path);
}

const last = "itinit.active";
export const lastTrip = () => readStored(last) ?? undefined;
export const keepLastTrip = (id: TripId) => void keepStored(last, id);

// Google returns everyone to the plain address, so this tab remembers where they were going.
const key = "itinit.return";

const returnable = (path: string) => !!placeAt(path) || !!inviteAt(path);

export function rememberAddress() {
  const path = window.location.pathname;
  if (returnable(path)) keepStored(key, path, "session");
}

export function returnToAddress() {
  const path = readStored(key, "session") ?? "";
  eraseStored(key, "session");
  if (returnable(path) && !returnable(window.location.pathname)) window.history.replaceState(null, "", path);
}
