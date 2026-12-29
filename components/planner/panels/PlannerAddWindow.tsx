"use client";

import { useState } from "react";
import { useAnchor } from "../../ui/hooks/useAnchor";
import { AddPlaceToStayWindow } from "../../adding/AddPlaceToStayWindow";
import { AddStayWindow } from "../../adding/AddStayWindow";
import { AddTransportWindow } from "../../adding/AddTransportWindow";
import type { Pasting } from "../../adding/adding";
import { emptyPaste } from "../../adding/paste/found";
import { PasteWindow } from "../../adding/paste/PasteWindow";
import type { Planner } from "../usePlanner";
import type { ShownWindow } from "./useAddWindows";

export function PlannerAddWindow({ view, changes, adding }: Pick<Planner, "view" | "changes" | "adding">) {
  const { shown } = adding.addWindows;
  return (
    shown && (
      <OpenWindow key={shown.editor.initial.id} view={view} changes={changes} adding={adding} shown={shown} />
    )
  );
}

function OpenWindow({
  view,
  changes,
  adding,
  shown,
}: Pick<Planner, "view" | "changes" | "adding"> & { shown: ShownWindow }) {
  const { items } = view;
  const { skipNight } = changes;
  const { addBookings, addingTransport, addingStay, addWindows } = adding;
  const { paste, setPaste } = adding;
  const { editor, spot } = shown;
  const { base, initial } = editor;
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
        person={view.planningFor.id}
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
        <AddTransportWindow {...window} {...addingTransport(editor)} editor={editor} pasting={pasting} />
      ) : initial.date ? (
        <AddStayWindow
          {...window}
          {...addingStay(editor)}
          editor={editor}
          pasting={pasting}
          near={items.filter((item) => item.date === initial.date)}
          skipNight={(day, people) => void skipNight(day, people)}
        />
      ) : (
        <AddPlaceToStayWindow {...window} adding={adding.adding} initial={initial} />
      )}
    </>
  );
}
