"use client";

import { useAnchor } from "../../ui/hooks/useAnchor";
import { AddHotelWindow } from "../../adding/AddHotelWindow";
import { AddStayWindow } from "../../adding/AddStayWindow";
import { AddTransportWindow } from "../../adding/AddTransportWindow";
import { homeRoute } from "../../transport/journeyDraft";
import type { Planner } from "../usePlanner";
import type { ShownWindow } from "./useAddWindows";

export function PlannerAddWindow({ planner }: { planner: Planner }) {
  const { shown } = planner.addWindows;
  return shown && <OpenWindow key={shown.editor.initial.id} planner={planner} shown={shown} />;
}

function OpenWindow({ planner, shown }: { planner: Planner; shown: ShownWindow }) {
  const { account, adding, addingJourney, addingStay, addWindows, entries, skipNight } = planner;
  const { editor, spot } = shown;
  const { base, initial, travelerId } = editor;
  const anchor = useAnchor("--add");
  const window = { anchor, onClose: addWindows.close };
  return (
    <>
      <span className="add-spot" style={{ ...spot, anchorName: anchor }} />
      {initial.category === "transport" ? (
        <AddTransportWindow
          {...window}
          {...addingJourney(editor)}
          editor={editor}
          home={homeRoute(base, account.settings.homeAirport, travelerId)}
        />
      ) : initial.date ? (
        <AddStayWindow
          {...window}
          {...addingStay(editor)}
          editor={editor}
          near={entries.filter((item) => item.date === initial.date)}
          skipNight={(day) => void skipNight(day)}
        />
      ) : (
        <AddHotelWindow {...window} adding={adding} initial={initial} />
      )}
    </>
  );
}
