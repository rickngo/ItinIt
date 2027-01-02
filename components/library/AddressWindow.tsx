"use client";

import { useState } from "react";
import { mapConfigured } from "@/lib/map/key";
import { AddressField } from "../map/AddressField";
import type { ChosenPlace } from "../map/chosenPlace";
import { DetailWindow } from "../ui/windows/DetailWindow";
import { type ActivityDetails, useDetailsDraft } from "./activityDetails";
import { ActivityField } from "./ActivityFields";
import type { Values } from "./activityValues";
import { type AreaChoice, choiceOfArea } from "./areaChoice";
import type { AreaPart } from "./areaPrompt";
import { AreaToggle } from "./AreaToggle";
import { PlaceOnMap } from "./PlaceOnMap";

export function AddressWindow({
  details,
  close,
  first,
}: {
  details: ActivityDetails;
  close: () => void;
  first?: AreaPart;
}) {
  const draft = useDetailsDraft(details);
  const [choice, setChoice] = useState<AreaChoice>();
  const { trip, activity } = details;
  const values = draft.source.values(activity);
  const change = (changes: Partial<Values>) => draft.source.change(activity, changes, true);
  const field = { trip, activity, first, edits: draft.source };

  function choose({ location, placeId, ...found }: ChosenPlace) {
    const next = choiceOfArea(found, values, choice);
    setChoice(next);
    change({ location, placeId, spot: "", ...next.yours });
  }
  return (
    <DetailWindow
      label="Address"
      dirty={draft.dirty}
      error={draft.error}
      errorId={"field-error-" + activity.id}
      close={close}
      leading={choice?.offered && <AreaToggle choice={choice} area={values} change={change} />}
      done={(_, leaving) => {
        if (draft.commit(leaving)) close();
      }}
    >
      {mapConfigured ? (
        <AddressField
          trip={trip}
          label="Address"
          value={values.location}
          input={{ placeholder: "Optional" }}
          type={(location) => {
            setChoice((now) => now && { ...now, offered: false });
            change({ location });
          }}
          choose={choose}
        />
      ) : (
        <ActivityField {...field} field="location" />
      )}
      <div className="fields">
        <ActivityField {...field} field="region" />
        <ActivityField {...field} field="subRegion" />
      </div>
      {mapConfigured && (
        <PlaceOnMap
          trip={trip}
          values={values}
          save={(last) => {
            if (draft.commit(false, last)) close();
          }}
        />
      )}
    </DetailWindow>
  );
}
