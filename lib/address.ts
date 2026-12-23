// Each trip and section has its own address, such as /trips/<trip id>/activities.
// The address gives no access. The database decides which trips an account can open.
const sections = { agenda: "", activity: "/activities", hotel: "/stays", transport: "/transport" };

export type TripSection = keyof typeof sections;
export type Place = { trip: string; section: TripSection };

export const addressOf = ({ trip, section }: Place) =>
  "/trips/" + encodeURIComponent(trip) + sections[section];

export function placeAt(path: string): Place | undefined {
  const [, trip, rest = ""] = /^\/trips\/([^/]+)(\/[^/]+)?\/?$/.exec(path) ?? [];
  const section = (Object.keys(sections) as TripSection[]).find((key) => sections[key] === rest);
  if (!trip || !section) return undefined;
  try {
    return { trip: decodeURIComponent(trip), section };
  } catch {
    return undefined;
  }
}

/** What the address bar asks for. The plain site address asks for nothing in particular. */
export const askedPlace = () => placeAt(window.location.pathname);

/** Changes the address without loading anything. `replace` leaves no step for the Back button. */
export function setAddress(place: Place, replace = false) {
  const path = addressOf(place);
  if (path === window.location.pathname) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", path);
}

// Google returns everyone to the plain address, so this tab remembers where they were going.
const key = "itinit.return";

export function rememberAddress() {
  const place = askedPlace();
  if (!place) return;
  try {
    sessionStorage.setItem(key, addressOf(place));
  } catch {
    // Without storage, sign-in opens the last trip.
  }
}

export function returnToAddress() {
  try {
    const place = placeAt(sessionStorage.getItem(key) ?? "");
    sessionStorage.removeItem(key);
    if (place && !askedPlace()) setAddress(place, true);
  } catch {
    // Nothing was remembered.
  }
}
