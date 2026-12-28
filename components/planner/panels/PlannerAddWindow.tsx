"use client";

import { useState } from "react";
import { useAnchor } from "../../ui/hooks/useAnchor";
import { AddHotelWindow } from "../../adding/AddHotelWindow";
import { AddStayWindow } from "../../adding/AddStayWindow";
import { AddTransportWindow } from "../../adding/AddTransportWindow";
import type { Pasting } from "../../adding/adding";
import { emptyPaste } from "../../adding/paste/found";
import { PasteWindow } from "../../adding/paste/PasteWindow";
import { homeRoute } from "../../transport/journeyDraft";
import type { Planner } from "../usePlanner";
import type { ShownWindow } from "./useAddWindows";

export function PlannerAddWindow({ planner }: { planner: Planner }) {
  const { shown } = planner.addWindows;
  return shown && <OpenWindow key={shown.editor.initial.id} planner={planner} shown={shown} />;
}

function OpenWindow({ planner, shown }: { planner: Planner; shown: ShownWindow }) {
  const { account, addBookings, adding, addingJourney, addingStay, addWindows, entries, skipNight } = planner;
  const { paste, setPaste } = planner;
  const { editor, spot } = shown;
  const { base, initial, travelerId } = editor;
  const anchor = useAnchor("--add");
  const [isPasting, setPasting] = useState(!!shown.pasting);
  const window = { anchor, onClose: addWindows.close };
  const transport = initial.category === "transport";
  // A window gives focus back to what had it before, and the row that was pressed is gone by then.
  const swap = (pasting: boolean) => {
    shown.button?.focus({ preventScroll: true });
    setPasting(pasting);
  };
  const pasting: Pasting = {
    shown: isPasting,
    start: () => swap(true),
    show: (leave) => (
      <PasteWindow
        {...window}
        trip={base}
        person={planner.planningFor.id}
        paste={paste}
        setPaste={setPaste}
        from={transport ? "Add transport" : "Add stay"}
        back={() => swap(false)}
        leave={leave}
        add={(found, base) =>
          addBookings(found, base, {
            clear: () => setPaste(emptyPaste),
            reopen: (id) => {
              if (id) setPaste((now) => ({ ...now, step: "fix", opened: id }));
              addWindows.reopen(shown);
            },
          })
        }
      />
    ),
  };
  return (
    <>
      <span className="add-spot" style={{ ...spot, anchorName: anchor }} />
      {transport ? (
        <AddTransportWindow
          {...window}
          {...addingJourney(editor)}
          editor={editor}
          pasting={pasting}
          home={homeRoute(base, account.settings.homeAirport, travelerId)}
        />
      ) : initial.date ? (
        <AddStayWindow
          {...window}
          {...addingStay(editor)}
          editor={editor}
          pasting={pasting}
          near={entries.filter((item) => item.date === initial.date)}
          skipNight={(day) => void skipNight(day)}
        />
      ) : (
        <AddHotelWindow {...window} adding={adding} initial={initial} />
      )}
    </>
  );
}
