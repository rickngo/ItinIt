import {
  changeCloudTraveler,
  CloudConflictError,
  type CloudTrip,
  createCloudTrip,
  DamagedTripError,
  isOpened,
  saveCloudTrip,
  TripAccessError,
} from "@/lib/cloud";
import type { TravelerAction, Trip } from "@/lib/model";
import { afterOwnEdits, type Edit, sameTrip, sentVersions } from "@/lib/planning";
import type { TripsStore } from "../../trips/useTrips";

type Sending = {
  edit: Edit;
  cloudTrip: CloudTrip;
  store: TripsStore;
  /** Every version this page has sent, to tell own edits from those of friends. */
  sent: Set<string>;
  create: boolean;
  traveler?: TravelerAction;
  reviewed?: string[];
  /** What the screen shows already. */
  plan?: Trip;
};

function unlessConflict(e: unknown) {
  if (!(e instanceof CloudConflictError)) throw e;
}

/** Sends one edit. When a friend was faster, it loads their version and tries once more if both can stay. */
export async function sendEdit(sending: Sending): Promise<CloudTrip> {
  const { edit, cloudTrip, store, sent, create, traveler, reviewed, plan } = sending;
  const { id } = cloudTrip.trip;

  function send(edit: Edit, latest: CloudTrip) {
    for (const version of sentVersions(edit)) sent.add(version);
    return saveCloudTrip(edit, latest, reviewed);
  }
  function keep(saved: CloudTrip) {
    if (plan && sameTrip(plan, saved.trip)) saved.trip = plan;
    store.wrote(saved);
    store.setTrips((prev) => [saved, ...prev.filter((c) => c.trip.id !== edit.next.id)]);
    return saved;
  }
  async function catchUp(e: unknown) {
    const latest = await store.reload({ only: [id] });
    const refreshed = latest.filter(isOpened).find((row) => row.trip.id === id);
    if (!refreshed) {
      store.hold(latest);
      throw new TripAccessError();
    }
    if (e instanceof CloudConflictError && !create && !traveler) {
      const own = afterOwnEdits(edit, refreshed.trip, sent);
      const saved = own && (await send(own, refreshed).catch(unlessConflict));
      if (saved) return keep(saved);
    }
    store.apply(latest);
    if (traveler && refreshed.revision !== cloudTrip.revision) throw new CloudConflictError();
    if (e instanceof CloudConflictError) e.latest = refreshed.trip;
    throw e;
  }

  try {
    if (traveler) return keep(await changeCloudTraveler(cloudTrip, traveler));
    return keep(await (create ? createCloudTrip(edit.next) : send(edit, store.openedTrip(id) ?? cloudTrip)));
  } catch (e) {
    if (e instanceof DamagedTripError) store.hold(await store.reload({ only: [id] }));
    else if (e instanceof CloudConflictError || e instanceof TripAccessError || traveler) return catchUp(e);
    throw e;
  }
}
