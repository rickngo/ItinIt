import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CalendarPlus,
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CheckCircle2,
  Square, SquareCheck,
  Columns3,
  ListFilter,
  Pencil,
  X,
} from "lucide-react";
import type { Trip, SavedActivity } from "@/lib/model";
import { CollectionHeading } from "./CollectionHeading";
import { InterestButton } from "./ActivityInterest";
import type {Selection} from "./selection";
import {SelectButton,SelectionBar} from "./GroupEdits";
import { ActivityField } from "./ActivityFields";
import { categoryColor, colorStyle, type Palette } from "./CategoryColors";
import { itemIcon } from "./itemIcons";
import { labels, type ActivityEdits, type Field } from "./useActivityEdits";
import {
  activityGroups,
  columns,
  compare,
  durationLabel,
  facets,
  groupFields,
  hasMultipleRegions,
  matches,
  placementLabel,
  type ActivityGroup,
  type ActivityRow,
  type ActivityView,
  type Column,
  type Facet,
  type Filters,
} from "./activityRows";

export type ActivityActions = {
  group: Selection;
  edits: ActivityEdits;
  selected?: string;
  details: (id: string, visits?: boolean) => void;
  schedule: (activity: SavedActivity) => void;
  create: (name: string) => Promise<string>;
  manage: () => void;
  entry?: { name: string; error?: string };
  setEntry: (entry?: { name: string; error?: string }) => void;
};

type FilterProps = {
  rows: ActivityRow[];
  filters: Filters;
  update: (filters: Filters) => void;
  viewer: string;
  clear: () => void;
};
const facetKeys = Object.keys(facets) as Facet[];

function filterTools({ rows, filters, update, viewer }: Omit<FilterProps, "clear">) {
  const people = new Map(rows.flatMap((row) => row.people.map((p) => [p.userId, p.name] as const)));
  return {
    label(key: Facet, value: string) {
      if (key === "people") return value === viewer ? "My interest" : people.get(value) || "Traveler";
      if (key === "count") return value + " interested";
      return value || "No " + facets[key].toLowerCase();
    },
    toggle(key: Facet, value: string) {
      const selected = filters[key] ?? [];
      update({
        ...filters,
        [key]: selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value],
      });
    },
  };
}

export function FilterChips(props: FilterProps) {
  const { label, toggle } = filterTools(props);
  const chips = facetKeys.flatMap((k) =>
    (props.filters[k] ?? []).map((value) => (
      <button
        key={k + value}
        className="filter-chip"
        aria-label={"Remove " + label(k, value)}
        onClick={() => toggle(k, value)}
      >
        {label(k, value)} <X size={13} />
      </button>
    )),
  );
  return chips.length > 0 && (
    <div className="filter-chips">
      {chips}
      <button className="activity-link" onClick={props.clear}>
        Clear all
      </button>
    </div>
  );
}

function FacetChoices({ facet, ...props }: FilterProps & { facet: Facet }) {
  const [expanded, setExpanded] = useState(false);
  const { label, toggle } = filterTools(props);
  const { rows, filters, viewer } = props;
  const choices = facetChoices(facet, rows, filters, viewer);
  return <>
    {choices.slice(0, expanded ? undefined : 6).map((value) => (
      <label key={value}>
        <input
          type="checkbox"
          checked={filters[facet]?.includes(value) ?? false}
          onChange={() => toggle(facet, value)}
        />
        {label(facet, value)}
      </label>
    ))}
    {choices.length > 6 && <button type="button" className="activity-link"
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Show fewer" : "Show all " + choices.length}
    </button>}
  </>;
}

function facetChoices(facet: Facet, rows: ActivityRow[], filters: Filters, viewer: string) {
  const choices = new Set([...rows.flatMap((r) => r.values[facet]), ...(filters[facet] ?? [])]);
  if (facet === "people") choices.add(viewer);
  if (facet === "status") ["Unplanned", "Planned", "Booked"].forEach((s) => choices.add(s));
  return [...choices].sort(compare);
}

/** Filters as collapsed rows, for the Library's narrow menu. */
export function FilterFacets(props: FilterProps) {
  const { rows, filters, viewer } = props;
  return facetKeys.filter((k) => facetChoices(k, rows, filters, viewer).length > 0).map((k) => (
    <details key={k} name="library-facet">
      <summary className="library-view-row">
        <span>{facets[k]}</span>
        <b>{filters[k]?.length ? filters[k].length + " selected" : "All"}</b>
      </summary>
      <div className="library-facet" role="group" aria-label={facets[k]}><FacetChoices {...props} facet={k} /></div>
    </details>
  ));
}

export function ActivityFilters(props: FilterProps) {
  const [open, setOpen] = useState(false);
  const { rows, filters, viewer } = props;
  const count = Object.values(filters).flat().length;
  return (
    <>
      <button className="outline-new" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ListFilter size={15} /> Filters{count ? " · " + count : ""}
      </button>
      <FilterChips {...props} />
      {open && (
        <div className="activity-facets" role="group" aria-label="Activity filters">
          {facetKeys.filter((k) => facetChoices(k, rows, filters, viewer).length > 0).map((k) => (
            <fieldset key={k}>
              <legend>{facets[k]}</legend>
              <FacetChoices {...props} facet={k} />
            </fieldset>
          ))}
        </div>
      )}
    </>
  );
}

export function QuickActivity({
  actions,
  disabled,
  added,
  cancel,
}: {
  actions: ActivityActions;
  disabled: boolean;
  added: (id: string) => void;
  cancel: () => void;
}) {
  const { name, error } = actions.entry!;
  return (
    <form
      className="quick-activity"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim() || disabled) return;
        try {
          added(await actions.create(name.trim()));
        } catch (failure) {
          actions.setEntry({
            name,
            error: failure instanceof Error ? failure.message : "Could not save activity.",
          });
        }
      }}
    >
      <label>
        Activity name
        <input
          autoFocus
          required
          placeholder="Activity name"
          value={name}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          disabled={disabled}
          onChange={(e) => actions.setEntry({ name: e.target.value })}
        />
      </label>
      <button className="primary" disabled={!name.trim() || disabled}>
        {error ? "Retry" : "Add"}
      </button>
      <button type="button" className="activity-link" disabled={disabled} onClick={cancel}>
        Cancel
      </button>
      {error && (
        <span role="alert" className="activity-problem">
          {error}
        </span>
      )}
    </form>
  );
}

const sizes = {
  name: "minmax(165px,1.7fr)",
  region: "minmax(103px,1fr)",
  category: "minmax(110px,1fr)",
  duration: "var(--duration-width, 98px)",
  interest: "var(--interest-width, 108px)",
  status: "minmax(140px,1.1fr)",
};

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
  const [editing, setEditing] = useState<{ id: string; field: Field; original: string }>();
  const [customize, setCustomize] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const { edits, selected, details, schedule } = actions;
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
    try { saved = localStorage.getItem(preference) ?? ""; } catch { /* Optional device setting. */ }
    setPreferred(groupFields.find(field => field === saved) ?? "");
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
  rest.sort((a, b) =>
    (descending ? -1 : 1) * compare(sortValue(a), sortValue(b)) || compare(a.name, b.name),
  );
  const groups = activityGroups(rest, field);
  // Searching exposes matches without changing which sections were open before.
  const [folded, setFolded] = useState(new Set<string>());
  const [searchFolded, setSearchFolded] = useState(new Set<string>());
  const searching = !!query.trim() || Object.values(settings.filters ?? {}).some(v => v.length);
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
  const orderIds = [...pinned, ...groups.flatMap(g => collapsed.has(g.key) ? [] : g.items)].map(row => row.a.id);
  const bulkIds = orderIds.filter(id => matching.has(id));
  const previousFilter = useRef({ query, filters: settings.filters });
  useLayoutEffect(() => {
    const changed = previousFilter.current.query !== query || previousFilter.current.filters !== settings.filters;
    previousFilter.current = { query, filters: settings.filters };
    if (!selection.active || selection.review) return;
    const allowed = new Set(changed ? bulkIds : orderIds);
    const kept = selection.ids.filter(id => allowed.has(id));
    if (kept.length !== selection.ids.length) selection.selectAll(kept);
  }, [query, settings.filters, selection, orderIds, bulkIds]);
  const tracks = visible.map((k) => (widths[k] ? widths[k] + "px" : sizes[k])).join(" ") + " 44px";
  function quickFilter(key: "category" | "status", label: string) {
    const values = settings.filters?.[key] ?? [];
    const options = new Set([...rows.flatMap(r => r.values[key]), ...values]);
    return <select className="quick-facet" aria-label={"Filter by " + facets[key].toLowerCase()}
      value={values.length > 1 ? "multiple" : values[0] ?? ""}
      onChange={e => update({ ...settings, filters: {
        ...settings.filters, [key]: e.target.value ? [e.target.value] : [],
      } })}>
      <option value="">{label}</option>
      {values.length > 1 && <option disabled value="multiple">{values.length} selected</option>}
      {[...options].sort(compare).map(value => <option key={value}>{value}</option>)}
    </select>;
  }
  // A frame can arrive before React mounts the new row or replaces an inline input.
  const [focusTarget, requestFocus] = useState<{ row: string } | "details">();
  useLayoutEffect(() => {
    if (!focusTarget) return;
    const button = focusTarget !== "details" && scroller.current?.querySelector<HTMLButtonElement>(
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
  function render(row: ActivityRow) {
    const { a, visits, booked, people } = row;
    const scheduleAction = visits.length ? "Add another visit" : "Schedule";
    const scheduleLabel = (visits.length ? "Add another visit to " : "Schedule ") + a.name;
    const mismatch = booked.some(v => v.mismatchedBookings?.some(b => b.activityId === a.id));
    const Icon = itemIcon(a.kind, a.subcategory);
    const active = selection.active ? selection.ids.includes(a.id) : selected === a.id;
    const outside = !matching.has(a.id);
    const editingField = editing?.id === a.id ? editing.field : undefined;
    function start(field: Field) {
      setEditing({ id: a.id, field, original: edits.values(a)[field] });
      details(a.id);
    }
    function inline(field: Field, value: ReactNode) {
      return editingField === field ? (
        <span
          className="editing-cell"
          ref={(el) => {
            if (el && !el.contains(document.activeElement))
              el.querySelector<HTMLElement>("input,select")?.focus();
          }}
          onBlur={() => setEditing(undefined)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "Escape") {
              e.preventDefault();
              if (e.key === "Escape" && editing && edits.values(a)[field] !== editing.original)
                edits.change(a, field, editing.original);
              requestFocus({ row: a.id });
              setEditing(undefined);
            }
          }}
        >
          <ActivityField field={field} activity={a} edits={edits} trip={trip} inline />
        </span>
      ) : (
        <button
          tabIndex={selection.active?-1:undefined}
          className="inline-value"
          title={"Edit " + labels[field].toLowerCase()}
          aria-label={"Edit " + labels[field].toLowerCase() + " for " + a.name}
          onClick={() => start(field)}
        >
          {value || "—"}
        </button>
      );
    }
    const cells: Record<Column, ReactNode> = {
      name: (
        <div className="activity-name">
          {editingField === "title" ? (
            inline("title", a.name)
          ) : (
            <>
              <button
                className="activity-title idea-card"
                aria-pressed={active}
                onClick={() => details(a.id)}
                onKeyDown={(e) => {
                  if (selection.active || e.shiftKey || e.ctrlKey || e.metaKey) {
                    if (e.key === " " || e.key === "Enter") {
                      e.preventDefault();
                      selection.pick(a.id,e,bulkIds);
                      return;
                    }
                    if (e.key === "F2") return;
                  }
                  if (e.key === "Enter") {
                    e.preventDefault();
                    details(a.id);
                    requestFocus("details");
                  }
                  if (e.key === "F2") {
                    e.preventDefault();
                    start("title");
                  }
                  if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
                  e.preventDefault();
                  const buttons = [
                    ...scroller.current!.querySelectorAll<HTMLButtonElement>(".activity-title"),
                  ];
                  const target =
                    buttons[buttons.indexOf(e.currentTarget) + (e.key === "ArrowUp" ? -1 : 1)];
                  target?.focus();
                  if (!selection.active) target?.click();
                }}
              >
                {selection.active && (active ? <SquareCheck className="group-check" size={18}/> : <Square className="group-check" size={18}/>)}
                <span
                  className="category-icon library-swatch"
                  role="img"
                  aria-label={a.subcategory || row.category}
                  style={colorStyle(categoryColor(a.kind, a.categoryIds, colors))}
                >
                  <Icon size={16} />
                </span>
                <span>
                  <strong>{a.name}</strong>
                  {outside && <small>Outside current filters</small>}
                  {edits.draft(a.id)?.error && <small className="activity-error">Not saved</small>}
                </span>
              </button>
              <button
                className="icon rename"
                aria-label={"Rename " + a.name}
                title="Rename (F2)"
                onClick={() => start("title")}
              >
                <Pencil size={13} />
              </button>
            </>
          )}
        </div>
      ),
      region: (
        <div className="location-cell">
          {field !== "region" && inline("region", row.region)}
          {field !== "subRegion" && inline("subRegion", row.subRegion)}
        </div>
      ),
      category: (
        <div>
          {field !== "category" && inline("category", row.category)}
          {inline("subcategory", a.subcategory)}
        </div>
      ),
      duration: inline("duration", durationLabel(row.duration)),
      interest: (
        <InterestButton
          people={people}
          viewer={viewer}
          name={a.name}
          disabled={interestDisabled}
          onToggle={() => toggle(a.id)}
        />
      ),
      status: (
        <button
          className="placement"
          data-planned={visits.length > 0}
          title={visits.length ? "Show all visits for " + a.name : "Schedule " + a.name}
          onClick={() => (visits.length ? details(a.id, true) : schedule(a))}
        >
          {visits.length > 0 && <Check size={14} aria-hidden="true" />}
          {visits.length > 1
            ? visits.length + " visits"
            : visits.length
              ? placementLabel(visits[0])
              : "Unplanned"}
          {visits.some((v) => v.options) && <small>Alternative</small>}
          {booked.length > 0 && (
            <small className={mismatch ? "booking-warning" : "is-booked"}>
              {mismatch ? "Check booking · " : <BadgeCheck size={13} />}
              {visits.length > 1 ? booked.length + " booked" : "Booked"}
            </small>
          )}
        </button>
      ),
    };
    return (
      <div
        key={a.id}
        className="activity-row library-entry"
        data-activity={a.id}
        data-selected={active}
        data-selecting={selection.active}
        {...(!creating && !disabled ? selection.handlers(a.id,()=>bulkIds) : {})}
        onClick={(e) => {
          if (!(e.target as Element).closest("button,input,select")) details(a.id);
        }}
      >
        {visible.map((k) => (
          <div key={k} inert={selection.active && k!=="name"} className={"cell activity-col-" + k}>
            {cells[k]}
          </div>
        ))}
        <button
          className="icon schedule"
          aria-label={scheduleLabel}
          data-action={scheduleAction}
          aria-description={[row.region, row.subRegion, a.subcategory, a.address].filter(Boolean).join(" · ") || undefined}
          disabled={disabled}
          onClick={() => schedule(a)}
        >
          <CalendarPlus size={16} />
        </button>
      </div>
    );
  }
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
          <small>{shown.length} of {rows.length} matching</small>
          <SelectButton selection={selection} disabled={disabled || creating} />
        </CollectionHeading>
        {creating && (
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
        )}
        <div className="activity-toolbar">
          {search}
          {quickFilter("category", "All categories")}
          {quickFilter("status", "All statuses")}
          {filters}
          <div className="activity-grouping">
            <select aria-label="Group by" value={group}
              onChange={e => chooseGroup(e.target.value as ActivityGroup)}>
              <option value="">No grouping</option>
              {groupFields.filter(k => k !== "region" || canGroupRegions).map(k =>
                <option key={k} value={k}>Group by {facets[k].toLowerCase()}</option>
              )}
            </select>
            {field && groups.length > 0 && <>
              <button className="icon" title="Expand all" aria-label="Expand all"
                onClick={() => fold(groups.map(g => g.key), false)}><ChevronsUpDown size={16} /></button>
              <button className="icon" title="Collapse all" aria-label="Collapse all"
                onClick={() => fold(groups.map(g => g.key), true)}><ChevronsDownUp size={16} /></button>
            </>}
          </div>
          <select
            className="activity-sort"
            aria-label="Sort activities"
            value={order + (descending ? "-" : "+")}
            onChange={(e) =>
              sort(e.target.value.slice(0, -1) as Column, e.target.value.endsWith("-"))
            }
          >
            {keys.flatMap((k) =>
              ["+", "-"].map((d) => (
                <option key={k + d} value={k + d}>
                  {headers[k]} {d === "+" ? "↑" : "↓"}
                </option>
              )),
            )}
          </select>
          <button
            className="outline-new columns-toggle"
            title="Choose columns"
            aria-label="Choose columns"
            aria-expanded={customize}
            onClick={() => setCustomize(!customize)}
          >
            <Columns3 size={16} />
          </button>
          {layout}
          {groupError && <div className="filter-chips" role="alert">
            Couldn’t save grouping on this device.
            <button className="activity-link" onClick={() => chooseGroup(preferred)}>Retry</button>
          </div>}
          {customize && (
            <div className="column-options">
              {view === "list" && <span className="compact-columns-note">Widen the list to see location, category and duration.</span>}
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
                className="activity-link"
                onClick={() => update({ ...settings, hidden: [], widths: {} })}
              >
                Reset columns
              </button>
            </div>
          )}
        </div>
      </div>
      <SelectionBar selection={selection} order={bulkIds} disabled={disabled || !!edits.drafts.length}/>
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
                    title="Drag or use arrow keys to resize"
                    onKeyDown={(e) => {
                      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                        e.preventDefault();
                        resize(
                          k,
                          e.currentTarget.parentElement!.offsetWidth +
                            (e.key === "ArrowLeft" ? -16 : 16),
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
                <CheckCircle2 size={15} />
                <h3>Recently added · {pinned.length}</h3>
                <button className="activity-link" onClick={() => setRecent([])}>
                  Dismiss
                </button>
              </div>
              {pinned.map(render)}
              {!!rest.length && (
                <h3>{shown.length === rows.length ? "Other activities" : "Matching activities"}</h3>
              )}
            </>
          )}
          {groups.map(({ key, label, items }) => {
            const closed = collapsed.has(key);
            return [
              field && <h3 className="activity-group" key={key}>
                <button aria-expanded={!closed} onClick={() => fold([key], !closed)}>
                  <ChevronRight size={15} aria-hidden="true" />
                  {label || "Unassigned"} <span>{items.length}</span>
                </button>
              </h3>,
              !closed && items.map(render),
            ];
          })}
          {!shown.length && !pinned.length && (
            <p>
              {rows.length ? "No matching activities." : "Add a name to save your first activity."}
            </p>
          )}
          {routines}
        </div>
      </div>
    </section>
  );
}
