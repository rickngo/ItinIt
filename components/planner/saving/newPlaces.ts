import type { Dispatch, SetStateAction } from "react";
import type { ActivityId, Trip } from "@/lib/model";
import { addPlaces, placesAdded } from "../../adding/mapList/addPlaces";
import { afterAdding, type FoundPlace, type MapListImport } from "../../adding/mapList/mapListImport";
import type { AddTogether } from "./addTogether";

export function newPlaces({
  added,
  change,
  addTogether,
}: {
  added: (ids: ActivityId[]) => void;
  change: Dispatch<SetStateAction<MapListImport>>;
  addTogether: AddTogether;
}) {
  const clear = () => change(afterAdding);
  return {
    addPlaces(places: FoundPlace[], base: Trip) {
      const next = addPlaces(base, places);
      const old = new Set(base.activities.map(({ id }) => id));
      const fresh = next.activities.filter(({ id, kind }) => !old.has(id) && kind !== "stay");
      void addTogether(next, base, {
        said: placesAdded(places),
        problem: "add these places",
        shown: () => {
          clear();
          added(fresh.map(({ id }) => id));
        },
        theirs: clear,
        reopen: () => {},
      });
    },
  };
}
