"use client";

import { useState } from "react";
import { MapPinned } from "lucide-react";
import { coordinatesIn, type Trip } from "@/lib/model";
import { lookupsFor } from "../map/lookups";
import { EditOnMap } from "../map/parts";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { kindOf, type Values, valuesToItem, writeSpot } from "./activityValues";

export function PlaceOnMap({
  trip,
  values,
  save,
}: {
  trip: Trip;
  values: Values;
  save: (last: Partial<Values>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const { category, location, region, spot, subcategory } = values;
  const fromAddress = { ...values, spot: "" };
  const hasAddress = lookupsFor(valuesToItem(fromAddress)).wanted.length > 0;
  const reset = {
    label: hasAddress ? "Use the address" : "Remove from map",
    run: () => save({ spot: "" }),
  };
  return (
    <>
      <button type="button" className="outline-new" onClick={() => setEditing(true)}>
        <MapPinned size={16} aria-hidden="true" /> Edit on map
      </button>
      {editing && (
        <EditOnMap
          trip={trip}
          place={lookupsFor(valuesToItem(values))}
          near={[region, trip.destination].filter((words) => words.trim())}
          mark={<ItemIcon kind={kindOf(category)} subcategory={subcategory} size={14} />}
          save={(at) => save({ spot: writeSpot(at) })}
          reset={spot && !coordinatesIn(location) ? reset : undefined}
          close={() => setEditing(false)}
        />
      )}
    </>
  );
}
