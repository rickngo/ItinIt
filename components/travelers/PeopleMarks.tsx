import { type TravelerId, travelerNames, type Trip } from "@/lib/model";
import { Avatar, useTravelerPhotos } from "../ui/marks/Avatar";
import { useItineraryNames } from "./ItineraryNames";

type People = { trip: Trip; ids: TravelerId[]; fit: number };

export function PeopleMarks({ trip, ids, fit }: People) {
  const labels = useItineraryNames();
  const photos = useTravelerPhotos();
  const shown = ids.length > fit ? Math.max(0, fit - 1) : ids.length;
  return (
    <>
      {ids.slice(0, shown).map((id) => (
        <Avatar key={id} small name={travelerNames(trip, [id], undefined, labels)} photo={photos.get(id)} />
      ))}
      {fit > 0 && shown < ids.length && (
        <span className="more-people" aria-hidden="true">
          +{ids.length - shown}
        </span>
      )}
    </>
  );
}

export function PersonName({ trip, id }: { trip: Trip; id: TravelerId }) {
  const name = travelerNames(trip, [id], undefined, useItineraryNames());
  return (
    <>
      <Avatar small name={name} photo={useTravelerPhotos().get(id)} />
      {name}
    </>
  );
}

/** Overlapping circles for a stay or transport, with the names as their hint. */
export function PeopleTogether(people: People) {
  const names = travelerNames(people.trip, people.ids, undefined, useItineraryNames());
  return (
    <span className="people-together" role="img" aria-label={names} data-hint={names}>
      <PeopleMarks {...people} />
    </span>
  );
}

export const inParts = (trip: Trip, ids: TravelerId[]) => ids.length < trip.travelers.length;
