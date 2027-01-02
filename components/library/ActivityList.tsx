"use client";

import { type CSSProperties, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight } from "lucide-react";
import type { ActivityId, AgendaItem, Trip } from "@/lib/model";
import { ImportButton } from "../adding/mapList/ImportButton";
import { AddWindow } from "../adding/parts";
import { ActivityMap } from "../map/parts";
import { selectionWithin } from "../selection/selection";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import type { Memory } from "../ui/hooks/memory";
import { useAnchoredWindow } from "../ui/hooks/useAnchoredWindow";
import { useFar } from "../ui/hooks/useFar";
import { useInView } from "../ui/hooks/useInView";
import { useSteady } from "../ui/hooks/useSteady";
import { ListHeading } from "../ui/lists/ListHeading";
import type { Palette } from "../ui/marks/CategoryColors";
import type { ActivityActions } from "./activityActions";
import { activityFacets } from "./activityFilters";
import type { Interest } from "./useActivityInterest";
import { type ActivityRow, activityRows, type Column } from "./activityRows";
import { ActivityToolbar } from "./ActivityToolbar";
import { ColumnGrip } from "./ColumnGrip";
import { type LibraryMemory, type LibraryView, useLibraryView } from "./libraryMemory";
import { useTopAfter } from "./listEffects";
import { type InlineEdit, type RowActions, SavedRow } from "./SavedRow";
import { type ActivityColumns, useActivityColumns } from "./useActivityColumns";
import { useActivityGroups } from "./useActivityGroups";

function Heading({
  column,
  columns,
  library: { activities, remember, sortOrder },
}: {
  column: Column;
  columns: ActivityColumns;
  library: LibraryView;
}) {
  const label = columns.headers[column];
  const sorted = (activities.sort ?? "name") === column;
  const Arrow = sortOrder === "za" ? ArrowDown : ArrowUp;
  return (
    <>
      <button
        aria-label={"Sort by " + label}
        onClick={() =>
          remember({
            sortOrder: sorted && sortOrder === "az" ? "za" : "az",
            activities: { ...activities, sort: column },
          })
        }
      >
        {label}
        {sorted && <Arrow size={14} data-hint={sortOrder === "za" ? "Descending" : "Ascending"} />}
      </button>
      <ColumnGrip label={label} resize={(width) => columns.resize(column, width)} />
    </>
  );
}

function useRowEditing(actions: ActivityActions, interest: Interest, shown: ActivityId[]) {
  const { details, edits, group, schedule } = actions;
  const [editing, setEditing] = useState<InlineEdit>();
  const rowActions: RowActions = useSteady({
    details,
    schedule,
    edit: (a, field) => setEditing({ id: a.id, field, original: edits.values(a)[field] }),
    stopEditing: () => setEditing(undefined),
    toggle: (id) => void interest.toggle(id),
    pick: group.pick,
    order: () => shown,
  });
  return { rowActions, editing };
}

export function ActivityList({
  trip,
  items,
  actions,
  memory,
  colors,
  interest,
  disabled,
  recent,
  dismissRecent,
}: {
  trip: Trip;
  items: AgendaItem[];
  actions: ActivityActions;
  memory: Memory<LibraryMemory>;
  colors: Palette;
  interest: Interest;
  disabled: boolean;
  recent: string[];
  dismissRecent: () => void;
}) {
  const create = useAnchoredWindow("--new");
  const library = useLibraryView(memory, trip.id, "activity");
  const { activities, query, remember, view } = library;
  const { viewer } = interest;
  const rows = activityRows(trip, items, interest.byActivity);
  const groups = useActivityGroups(rows, library, recent, viewer);
  const { bulkIds, collapsed, field, fold, matching, order, pinned } = groups;
  const columns = useActivityColumns(viewer, field);
  const scroller = useRef<HTMLDivElement>(null);
  useInView(
    () => scroller.current?.querySelector<HTMLElement>('[data-selected="true"]'),
    actions.selected,
    view,
  );
  useTopAfter(scroller, query, activities.filters, recent[0]);
  const selection = selectionWithin(actions.group, order);
  const { rowActions, editing } = useRowEditing(actions, interest, bulkIds);
  useFar(scroller, ".activity-row", groups);
  const line = (row: ActivityRow) => (
    <SavedRow
      key={row.a.id}
      row={row}
      trip={trip}
      actions={rowActions}
      colors={colors}
      viewer={viewer}
      disabled={disabled}
      waiting={interest.disabled}
      visible={columns.visible}
      groupedBy={field}
      selecting={selection.active}
      active={selection.active ? selection.ids.includes(row.a.id) : actions.selected === row.a.id}
      outside={!matching.has(row.a.id)}
      draft={actions.edits.draft(row.a.id)}
      editing={editing?.id === row.a.id ? { ...editing, edits: actions.edits } : undefined}
      handlers={actions.group.handlers}
      scroller={scroller}
    />
  );
  return (
    <section className="ideas full activity-library activity-page">
      <div className="activity-controls">
        <ListHeading
          title="Activities"
          action="New activity"
          disabled={disabled || selection.active}
          create={create}
        >
          <ImportButton disabled={disabled || selection.active} />
          <SelectionBar
            selection={selection}
            order={bulkIds}
            disabled={disabled || !!actions.edits.drafts.length}
          />
        </ListHeading>
        {create.open && <AddWindow anchor={create.anchor} onClose={create.close} />}
        <ActivityToolbar
          library={library}
          groups={groups}
          columns={columns}
          filters={activityFacets({
            rows,
            viewer,
            filters: activities.filters ?? {},
            update: (filters) => remember({ activities: { ...activities, filters } }),
          })}
        />
      </div>
      {view === "map" && (
        <ActivityMap
          trip={trip}
          rows={rows.filter((row) => matching.has(row.a.id))}
          colors={colors}
          selected={actions.selected}
          details={actions.details}
          findPlace={(id) => actions.fill(id, "address")}
        />
      )}
      <div className={"activity-scroll " + view} ref={scroller} hidden={view === "map"}>
        <div className="activity-table" style={{ "--columns": columns.tracks } as CSSProperties}>
          <div className="activity-head">
            {columns.visible.map((k) => (
              <div key={k} className={"head-" + k}>
                {k === "name" && <SelectButton selection={selection} disabled={disabled} />}
                <Heading column={k} columns={columns} library={library} />
              </div>
            ))}
          </div>
          {pinned.length > 0 && (
            <>
              <div className="recent-heading">
                <Check size={16} />
                <h3>Recently added · {pinned.length}</h3>
                <button className="activity-link" onClick={dismissRecent}>
                  Dismiss
                </button>
              </div>
              {pinned.map(line)}
              {!!groups.groups.length && (
                <h3>{groups.shown === rows.length ? "Other activities" : "Matching activities"}</h3>
              )}
            </>
          )}
          {groups.groups.map((group) => {
            const closed = collapsed.has(group.key);
            return [
              field && (
                <h3 className="activity-group" key={group.key}>
                  <button aria-expanded={!closed} onClick={() => fold(group.key, !closed)}>
                    <ChevronRight size={16} aria-hidden="true" />
                    {group.label || "Unassigned"} <span>{group.items.length}</span>
                  </button>
                </h3>
              ),
              !closed && group.items.map(line),
            ];
          })}
          {!groups.shown && !pinned.length && (
            <p>{rows.length ? "No matching activities." : "Add a name to save your first activity."}</p>
          )}
        </div>
      </div>
    </section>
  );
}
