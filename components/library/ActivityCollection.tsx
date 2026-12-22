"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns3,
} from "lucide-react";
import type { Trip } from "@/lib/model";
import type { Palette } from "../ui/CategoryColors";
import { CollectionHeading } from "../ui/CollectionHeading";
import { SelectButton, SelectionBar } from "../selection/SelectionBar";
import { ViewMenu } from "../ui/ViewMenu";
import type { ActivityActions } from "./activityActions";
import {
  type ActivityGroup,
  activityGroups,
  type ActivityRow,
  type ActivityView,
  type Column,
  columns,
  compare,
  facets,
  groupFields,
  hasMultipleRegions,
  matches,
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
export default function ActivityCollection({
  trip,
  rows,
  actions,
  query,
  settings,
  update,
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
  update: (settings: ActivityView) => void;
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
  const { sort: order = "name", widths = {}, hidden = [] } = settings;
  const preference = "itinit.group.activities." + viewer;
  const [preferred, setPreferred] = useState<ActivityGroup>("");
  const [groupError, setGroupError] = useState(false);
  useLayoutEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem(preference) ?? "";
    } catch {
      /* Optional device setting. */
    }
    setPreferred(groupFields.find((field) => field === saved) ?? "");
    setGroupError(false);
  }, [preference]);
  function chooseGroup(value: ActivityGroup) {
    setPreferred(value);
    try {
      localStorage.setItem(preference, value);
      setGroupError(false);
    } catch {
      setGroupError(true);
    }
  }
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
  rest.sort((a, b) => (descending ? -1 : 1) * compare(sortValue(a), sortValue(b)) || compare(a.name, b.name));
  const groups = activityGroups(rest, field);
  // Searching exposes matches without changing which sections were open before.
  const [folded, setFolded] = useState(new Set<string>());
  const [searchFolded, setSearchFolded] = useState(new Set<string>());
  const searching = !!query.trim() || Object.values(settings.filters ?? {}).some((v) => v.length);
  useLayoutEffect(() => {
    setSearchFolded(new Set());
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
  const [focusTarget, requestFocus] = useState<FocusTarget>();
  useLayoutEffect(() => {
    if (!focusTarget) return;
    const button =
      focusTarget !== "details" &&
      scroller.current?.querySelector<HTMLButtonElement>(
        `[data-activity="${CSS.escape(focusTarget.row)}"] .activity-title`,
      );
    if (button && button.offsetWidth) button.focus();
    else document.querySelector<HTMLInputElement>(".activity-fields input")?.focus();
    requestFocus(undefined);
  }, [focusTarget]);
  function resize(key: Column, value: number) {
    update({
      ...settings,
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
          count={shown.length === rows.length ? rows.length : shown.length + " of " + rows.length}
          action="New activity"
          buttonRef={createButton}
          disabled={disabled || creating || selection.active}
          onCreate={() => actions.setEntry({ name: "" })}
        >
          <SelectionBar selection={selection} order={bulkIds} disabled={disabled || !!edits.drafts.length} />
          <SelectButton selection={selection} disabled={disabled || creating} />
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
          <div className="activity-grouping">
            <select
              aria-label="Group by"
              value={group}
              onChange={(e) => chooseGroup(e.target.value as ActivityGroup)}
            >
              <option value="">No grouping</option>
              {groupFields
                .filter((k) => k !== "region" || canGroupRegions)
                .map((k) => (
                  <option key={k} value={k}>
                    Group by {facets[k].toLowerCase()}
                  </option>
                ))}
            </select>
            <>
              <button
                className="icon"
                data-hint="Expand all"
                aria-label="Expand all"
                disabled={!field}
                onClick={() =>
                  fold(
                    groups.map((g) => g.key),
                    false,
                  )
                }
              >
                <ChevronsUpDown size={16} />
              </button>
              <button
                className="icon"
                data-hint="Collapse all"
                aria-label="Collapse all"
                disabled={!field}
                onClick={() =>
                  fold(
                    groups.map((g) => g.key),
                    true,
                  )
                }
              >
                <ChevronsDownUp size={16} />
              </button>
            </>
          </div>
          <select
            className="activity-sort"
            aria-label="Sort activities"
            value={order + (descending ? "-" : "+")}
            onChange={(e) => sort(e.target.value.slice(0, -1) as Column, e.target.value.endsWith("-"))}
          >
            {keys.flatMap((k) =>
              ["+", "-"].map((d) => (
                <option key={k + d} value={k + d}>
                  {headers[k]} {d === "+" ? "↑" : "↓"}
                </option>
              )),
            )}
          </select>
          <ViewMenu label="Columns" icon={<Columns3 size={16} />} className="outline-new columns-toggle">
            {view === "list" && (
              <span className="compact-columns-note">
                Widen the list to see location, category and duration.
              </span>
            )}
            {keys.slice(1).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(k)}
                  onChange={() =>
                    update({
                      ...settings,
                      hidden: hidden.includes(k) ? hidden.filter((h) => h !== k) : [...hidden, k],
                    })
                  }
                />
                {headers[k]}
              </label>
            ))}
            <button
              type="button"
              className="activity-link"
              onClick={() => update({ ...settings, hidden: [], widths: {} })}
            >
              Reset columns
            </button>
          </ViewMenu>
          {layout}
          {groupError && (
            <div className="filter-chips" role="alert">
              Couldn’t save grouping on this device.
              <button className="activity-link" onClick={() => chooseGroup(preferred)}>
                Retry
              </button>
            </div>
          )}
        </div>
      </div>
      <div className={"activity-scroll " + view} ref={scroller}>
        <div className="activity-table" style={{ gridTemplateColumns: tracks }}>
          {view === "list" && (
            <div className="activity-head">
              {visible.map((k) => (
                <div key={k}>
                  <button aria-label={"Sort by " + headers[k]} onClick={() => sort(k)}>
                    {headers[k]}
                    {order === k && (descending ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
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
          )}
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
