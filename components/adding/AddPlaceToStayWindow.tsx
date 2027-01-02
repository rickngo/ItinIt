"use client";

import { useState } from "react";
import { BedDouble } from "lucide-react";
import type { ItemDraft } from "@/lib/model";
import { suggestedStay } from "@/lib/suggestedType";
import { TypePicker } from "../library/TypePicker";
import { withName, withPlace } from "../map/chosenPlace";
import { useTyping } from "../ui/windows/typing";
import type { Adding } from "./adding";
import { NameField } from "./NameField";
import { useAddWindow } from "./useAddWindow";
import { WindowActions, WindowForm } from "./WindowForm";

export function AddPlaceToStayWindow({
  initial,
  adding,
  anchor,
  onClose,
}: {
  initial: ItemDraft;
  adding: Adding;
  anchor: string;
  onClose: () => void;
}) {
  const [trip] = useState(adding.trip);
  const state = useAddWindow(onClose);
  const [placeToStay, setPlaceToStay] = useState(initial);
  const [picked, pick] = useState<string>();
  const [nameMissing, setNameMissing] = useState(false);
  const name = placeToStay.title.trim();
  const entered = !!name || picked !== undefined;
  useTyping(entered);
  const subcategory = picked ?? suggestedStay(name);
  const draft: ItemDraft = { ...placeToStay, title: name, subcategory, typed: true };
  return (
    <WindowForm
      state={state}
      anchor={anchor}
      label="New place to stay"
      error={nameMissing ? "Enter a name." : ""}
      leave={() => entered && adding.pause(draft, trip)}
      submit={() => {
        setNameMissing(!name);
        if (name) state.finish(() => adding.save(draft, trip));
        else state.focusFirst();
      }}
    >
      <NameField
        icon={BedDouble}
        placeholder="Place to stay"
        value={placeToStay.title}
        change={(value) => {
          setPlaceToStay((now) => withName(now, value));
          setNameMissing(false);
        }}
        places={{
          trip,
          address: placeToStay.location,
          choose: (place) => {
            setPlaceToStay((now) => withPlace(now, place));
            setNameMissing(false);
          },
        }}
      />
      <div className="form add-fields">
        <TypePicker
          trip={trip}
          among={["stay"]}
          chosen={{ category: "stay", subcategory }}
          pick={(type) => pick(type.subcategory)}
        />
        <WindowActions
          words="Save place to stay"
          openDetails={() => state.finish(() => adding.openDetails(draft, trip, entered))}
        />
      </div>
    </WindowForm>
  );
}
