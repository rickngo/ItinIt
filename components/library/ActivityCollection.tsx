"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronRight, Columns3 } from "lucide-react";
import type { Trip } from "@/lib/model";
import type { Palette } from "../ui/CategoryColors";
import { CollectionHeading } from "../ui/CollectionHeading";
import { usePreference } from "../ui/usePreference";
import { useScoped } from "../ui/useScoped";
import { useStored } from "../ui/useStored";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { ListCount } from "../ui/ListCount";
import { GroupMenu, SortMenu } from "../ui/ListMenus";
import { ViewMenu } from "../ui/ViewMenu";
import type { ActivityActions } from "./activityActions";
import {
  type ActivityGroup,
  activityGroups,
  type ActivityRow,
  type ActivityView,
  type Column,
  columns,
  columnSettings,
  compare,
  compareColumn,
  facets,
  groupFields,
  hasMultipleRegions,
  initialColumns,
  matches,
  sortChoices,
} from "./activityRows";
import { CollectionRow, type FocusTarget, type InlineEdit } from "./CollectionRow";
import { QuickActivity } from "./QuickActivity";

const sizes = {
  name: "minmax(165px,1.7fr)",
  region: "minmax(103px,1fr)",
  category: "minmax(110px,1fr)",
  duration: "var(--duration-width, 98px)",
  interest: "var(--interest-width, 108px)",
  status: "minmax(140px,1.1fr)",
};

/** The full list of saved activities, with search, grouping, columns and editing in place. */
const nothing = new Set<string>();

export default function ActivityCollection({
  trip,
  rows,
  actions,
  query,
  settings,
  view,
  descending,
  sort,
  colors,
  viewer,
  toggle,
  interestDisabled,
  disabled,
  search,
  layout,
  filters,
  routines,
}: {
  trip: Trip;
  rows: ActivityRow[];
  actions: ActivityActions;
  query: string;
  settings: ActivityView;
  view: "cards" | "list";
  descending: boolean;
  sort: (key: Column, descending?: boolean) => void;
  colors: Palette;
  viewer: string;
  toggle: (id: string) => void;
  interestDisabled: boolean;
  disabled: boolean;
  search: ReactNode;
  layout: ReactNode;
  filters: ReactNode;
  routines: ReactNode;
}) {
  const creating = !!actions.entry;
  const createButton = useRef<HTMLButtonElement>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [editing, setEditing] = useState<InlineEdit>();
  const scroller = useRef<HTMLDivElement>(null);
  const { edits, selected } = actions;
  // Opening the panel can reflow the list into taller, compact rows.
  useLayoutEffect(() => {
    if (!selected) return;
    const row = scroller.current?.querySelector<HTMLElement>('[data-selected="true"]');
    if (row?.offsetWidth) row.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [selected, view]);
  const { sort: order = "name" } = settings;
  const columnView = usePreference("itinit.columns.activities." + viewer, columnSettings, initialColumns);
  const { widths, hidden } = columnView.value;
  const preference = "itinit.group.activities." + viewer;
  const stored = useStored(preference);
  const preferred: ActivityGroup = groupFields.find((field) => field === stored.value) ?? "";
  const keys = Object.keys(columns) as Column[];
  const visible = keys.filter((k) => !hidden.includes(k));
  const shown = rows.filter((r) => matches(r, query, settings.filters));
  const matching = new Set(shown.map((r) => r.a.id));
  const pinned = recent.flatMap((id) => rows.filter((row) => row.a.id === id));
  const rest = shown.filter((r) => !recent.includes(r.a.id));
  const canGroupRegions = hasMultipleRegions(rows);
  const group = preferred === "region" && !canGroupRegions ? "" : preferred;
  const field = group === "region" && !hasMultipleRegions(rest) ? "" : group;
  function sortValue(row: ActivityRow) {
    if (order === "region" && field === "region") return row.subRegion;
    if (order === "category" && field === "category") return row.a.subcategory ?? "";
    return row[order];
  }
  rest.sort((a, b) => compareColumn(sortValue(a), sortValue(b), descending) || compare(a.name, b.name));
  const groups = activityGroups(rest, field);
  // Searching exposes matches without changing which sections were open before.
  const [folded, setFolded] = useState(new Set<string>());
  const [searchFolded, setSearchFolded] = useScoped(JSON.stringify([query, settings.filters]), nothing);
  const searching = !!query.trim() || Object.values(settings.filters ?? {}).some((v) => v.length);
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [query, settings.filters]);
  const collapsed = searching ? searchFolded : folded;
  function fold(keys: string[], close: boolean) {
    const next = new Set(collapsed);
    for (const key of keys) {
      if (close) next.add(key);
      else next.delete(key);
    }
    (searching ? setSearchFolded : setFolded)(next);
  }
  const foldAll = (close: boolean) =>
    fold(
      groups.map((g) => g.key),
      close,
    );
  const headers = {
    ...columns,
    region: field === "region" ? "Subregion" : field === "subRegion" ? "Region" : "Location",
    category: field === "category" ? "Subcategory" : "Category",
  };
  const selection = actions.group;
  // Recent exceptions remain individually selectable but are outside filtered bulk operations.
  const orderIds = [...pinned, ...groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.items))].map(
    (row) => row.a.id,
  );
  const bulkIds = orderIds.filter((id) => matching.has(id));
  const previousFilter = useRef({ query, filters: settings.filters });
  useLayoutEffect(() => {
    const changed =
      previousFilter.current.query !== query || previousFilter.current.filters !== settings.filters;
    previousFilter.current = { query, filters: settings.filters };
    if (!selection.active || selection.review) return;
    const allowed = new Set(changed ? bulkIds : orderIds);
    const kept = selection.ids.filter((id) => allowed.has(id));
    if (kept.length !== selection.ids.length) selection.selectAll(kept);
  }, [query, settings.filters, selection, orderIds, bulkIds]);
  const tracks = visible.map((k) => (widths[k] ? widths[k] + "px" : sizes[k])).join(" ") + " 44px";
  // A frame can arrive before React mounts the new row or replaces an inline input.
  const [focus, setFocus] = useState<{ target: FocusTarget }>();
  const requestFocus = (target: FocusTarget) => setFocus({ target });
  useLayoutEffect(() => {
    if (!focus) return;
    const { target } = focus;
    const button =
      target !== "details" &&
      scroller.current?.querySelector<HTMLButtonElement>(
        `[data-activity="${CSS.escape(target.row)}"] .activity-title`,
      );
    if (button && button.offsetWidth) button.focus();
    else document.querySelector<HTMLInputElement>(".activity-fields input")?.focus();
  }, [focus]);
  function resize(key: Column, value: number) {
    columnView.save({
      hidden,
      widths: { ...widths, [key]: Math.max(key === "name" ? 160 : 98, Math.min(value, 580)) },
    });
  }
  const shared = {
    trip,
    actions,
    colors,
    viewer,
    toggle,
    interestDisabled,
    disabled,
    visible,
    field,
    matching,
    bulkIds,
    editing,
    setEditing,
    requestFocus,
    scroller,
  };
  return (
    <section className="ideas full activity-library activity-collection">
      <div className="activity-controls">
        <CollectionHeading
          title="Activities"
          action="New activity"
          buttonRef={createButton}
          disabled={disabled || creating || selection.active}
          onCreate={() => actions.setEntry({ name: "" })}
        >
          <SelectionBar selection={selection} order={bulkIds} disabled={disabled || !!edits.drafts.length} />
        </CollectionHeading>
        <div className="activity-toolbar">
          {creating ? (
            <QuickActivity
              actions={actions}
              disabled={disabled}
              cancel={() => {
                actions.setEntry();
                requestAnimationFrame(() => createButton.current?.focus());
              }}
              added={(id) => {
                actions.setEntry();
                setRecent((prev) => [id, ...prev]);
                scroller.current?.scrollTo(0, 0);
                requestFocus({ row: id });
              }}
            />
          ) : (
            search
          )}
          {filters}
          <GroupMenu
            choices={groupFields
              .filter((k) => k !== "region" || canGroupRegions)
              .map((k) => ({ value: k, label: facets[k] }))}
            value={group}
            choose={stored.save}
            folding={!!field}
            expand={() => foldAll(false)}
            collapse={() => foldAll(true)}
          />
          <SortMenu choices={sortChoices(headers)} value={order} descending={descending} change={sort} />
          <div className="tools view-tools">
            <ListCount shown={shown.length} total={rows.length} one="activity" many="activities" />
            <ViewMenu label="Columns" icon={<Columns3 size={16} />} className="tool columns-toggle">
              {view === "list" && (
                <span className="compact-columns-note">Widen the list to see every column.</span>
              )}
              {keys.slice(1).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={!hidden.includes(k)}
                    onChange={() =>
                      columnView.save({
                        widths,
                        hidden: hidden.includes(k) ? hidden.filter((h) => h !== k) : [...hidden, k],
                      })
                    }
                  />
                  {headers[k]}
                </label>
              ))}
              <button type="button" className="activity-link" onClick={() => columnView.save(initialColumns)}>
                Reset columns
              </button>
            </ViewMenu>
            {layout}
          </div>
          {(stored.failed || columnView.error) && (
            <div className="filter-chips" role="alert">
              Couldn’t save {stored.failed ? "grouping" : "columns"} on this device.
              <button
                className="activity-link"
                onClick={() => (stored.failed ? stored.save(preferred) : columnView.save(columnView.value))}
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={"activity-scroll " + view} ref={scroller}>
        <div className="activity-table" style={{ gridTemplateColumns: tracks }}>
          <div className="activity-head">
            {visible.map((k) => (
              <div key={k} className={"head-" + k}>
                {k === "name" && <SelectButton selection={selection} disabled={disabled || creating} />}
                <button aria-label={"Sort by " + headers[k]} onClick={() => sort(k)}>
                  {headers[k]}
                  {order === k &&
                    (descending ? (
                      <ArrowDown size={14} data-hint="Descending" />
                    ) : (
                      <ArrowUp size={14} data-hint="Ascending" />
                    ))}
                </button>
                <button
                  className="column-grip"
                  aria-label={"Resize " + headers[k]}
                  data-hint="Drag to resize"
                  onKeyDown={(e) => {
                    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                      e.preventDefault();
                      resize(
                        k,
                        e.currentTarget.parentElement!.offsetWidth + (e.key === "ArrowLeft" ? -16 : 16),
                      );
                    }
                  }}
                  onPointerDown={(e) => {
                    const start = e.clientX,
                      width = e.currentTarget.parentElement!.offsetWidth,
                      grip = e.currentTarget;
                    grip.setPointerCapture(e.pointerId);
                    grip.onpointermove = (event) => resize(k, width + event.clientX - start);
                    grip.onlostpointercapture = () => {
                      grip.onpointermove = null;
                    };
                  }}
                />
              </div>
            ))}
          </div>
          {pinned.length > 0 && (
            <>
              <div className="recent-heading">
                <Check size={16} />
                <h3>Recently added · {pinned.length}</h3>
                <button className="activity-link" onClick={() => setRecent([])}>
                  Dismiss
                </button>
              </div>
              {pinned.map((row) => (
                <CollectionRow key={row.a.id} row={row} {...shared} />
              ))}
              {!!rest.length && (
                <h3>{shown.length === rows.length ? "Other activities" : "Matching activities"}</h3>
              )}
            </>
          )}
          {groups.map(({ key, label, items }) => {
            const closed = collapsed.has(key);
            return [
              field && (
                <h3 className="activity-group" key={key}>
                  <button aria-expanded={!closed} onClick={() => fold([key], !closed)}>
                    <ChevronRight size={16} aria-hidden="true" />
                    {label || "Unassigned"} <span>{items.length}</span>
                  </button>
                </h3>
              ),
              !closed && items.map((row) => <CollectionRow key={row.a.id} row={row} {...shared} />),
            ];
          })}
          {!shown.length && !pinned.length && (
            <p>{rows.length ? "No matching activities." : "Add a name to save your first activity."}</p>
          )}
          {routines}
        </div>
      </div>
    </section>
  );
}
