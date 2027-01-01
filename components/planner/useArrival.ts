import type { TripId } from "@/lib/model";
import { type Place, setAddress } from "@/lib/address";
import { isOpened, type ListedTrip } from "@/lib/cloud";
import type { TripsStore } from "../trips/useTrips";
import type { useNotices } from "./header/useNotices";
import { goneMessage, type Page } from "./usePage";
import { useBackButton } from "./usePlace";

/** Follows the browser's Back and Forward, unless something here needs an answer first. */
export function useArrival({
  place,
  page: { navigate, setActive, visitTrip },
  shownTrip,
  cloud,
  store,
  notices,
  stays,
}: {
  place: Place;
  page: Page;
  shownTrip: TripId;
  cloud: ListedTrip[];
  store: TripsStore;
  notices: ReturnType<typeof useNotices>;
  stays: () => boolean;
}) {
  function load({ trip, section }: Place) {
    const stay = () => setAddress({ trip: shownTrip, section: place.section }, true);
    store.openTrip(trip).then(
      (found) => {
        if (found !== "opened") stay();
        visitTrip(trip, found, section);
      },
      (e: unknown) => {
        stay();
        notices.report("open that trip", e);
      },
    );
  }
  useBackButton(place, (next) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (stays()) return false;
    const listed = cloud.find((c) => c.trip.id === next.trip);
    if (next.trip === shownTrip) navigate(next.section);
    else if (!listed) {
      notices.setResult(goneMessage);
      return false;
    } else if (isOpened(listed)) setActive(next.trip, false, next.section);
    else load(next);
    return true;
  });
}
