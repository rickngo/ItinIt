"use client";

import type { ReactNode } from "react";
import { asId, type AnyId, type ItemId, itemTitle } from "@/lib/model";
import { type Choose, ItemRows } from "../agenda/menu/ItemRows";
import { SavedMenuRows } from "../library/SavedMenuRows";
import { useContextMenu } from "../ui/hooks/useContextMenu";
import { useListener } from "../ui/hooks/useListener";
import { ContextMenu, MenuPoint } from "../ui/windows/ContextMenu";
import { useRemoving } from "./removals/useRemoving";
import type { Planner } from "./usePlanner";

type Target = { kind: "saved" | "planned" | "transport"; id: AnyId };

function targetOf(pressed: Element): Target | undefined {
  if (pressed.closest("a, input, select, textarea")) return;
  const row = pressed.closest<HTMLElement>("[data-activity], [data-stay], [data-transport]");
  const { activity, occurrence, stay, transport } = row?.dataset ?? {};
  if (transport) return { kind: "transport", id: asId(transport) };
  const planned = occurrence ?? stay;
  if (planned) return { kind: "planned", id: asId(planned) };
  return activity ? { kind: "saved", id: asId(activity) } : undefined;
}

type Props = Pick<Planner, "view" | "page" | "group" | "openers" | "saving" | "changes" | "library">;

function rowsOf(
  { view, page, group, openers, library }: Props,
  { kind, id }: Target,
  choose: Choose,
  remove: (id: ItemId) => void,
): [string, ReactNode] | undefined {
  const { items, travelerId, trip } = view;
  if (kind === "saved") {
    const activity = trip.activities.find((a) => a.id === id);
    if (!activity) return;
    const { actions } = library;
    return [
      activity.name,
      <SavedMenuRows key="saved" {...{ activity, items, actions, choose }} remove={() => remove(id)} />,
    ];
  }
  const transport = kind === "transport" ? trip.transport.find((t) => t.id === id) : undefined;
  const legs = transport?.legs.map((leg) => leg.id);
  const item = items.find((row) => row.id === (legs?.[0] ?? id));
  if (!item) return;
  return [
    itemTitle(item),
    <ItemRows
      key="planned"
      {...{ items, travelerId, trip, choose }}
      id={item.id}
      together={legs}
      selection={group}
      unsavedDetails={!!library.edits.drafts.length}
      onAddOptions={openers.addOptions}
      onEdit={transport ? () => openers.openTransport(transport) : openers.edit}
      onPlanSeparately={openers.planSeparately}
      onRemove={remove}
      onView={page.tab === "agenda" ? undefined : () => page.showOnAgenda(item)}
    />,
  ];
}

/** Opens the right-click menu on whatever row of the lists inside it was pressed. */
export function ListMenu({ children, ...props }: Props & { children: ReactNode }) {
  const { view, group, saving, changes, library } = props;
  const { anchor, close, open, shown } = useContextMenu<Target>();
  const { remove, question } = useRemoving({ view, saving, changes, library });
  useListener("window", ["scroll", "resize"], close, { active: !!shown, capture: true });
  const choose: Choose = (act) => () => {
    close();
    act();
  };
  const rows = shown && rowsOf(props, shown.target, choose, remove);
  return (
    <div
      className="list-menu"
      onContextMenu={(event) => {
        const target = targetOf(event.target as Element);
        if (target && !saving.busy && !group.active) open(event, target);
      }}
    >
      {children}
      {shown && rows && (
        <>
          <MenuPoint anchor={anchor} at={shown.at} fixed />
          <ContextMenu key={shown.serial} label={rows[0]} anchor={anchor} close={close}>
            {rows[1]}
          </ContextMenu>
        </>
      )}
      {question}
    </div>
  );
}
