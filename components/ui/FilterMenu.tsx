import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { ListFilter } from "lucide-react";
import { ViewMenu } from "./ViewMenu";

export type FacetList = {
  key: string;
  label: string;
  choices: { value: string; label: string }[];
  chosen: string[];
  toggle: (value: string) => void;
}[];

type Filters = { facets: FacetList; clear: () => void };

const filterCount = (facets: FacetList) => facets.reduce((sum, f) => sum + f.chosen.length, 0);

/**
 * Fields on the left and the choices of one field on the right, so moving between
 * fields never changes the window's size. The Library adds its sorting and layout.
 */
function FilterPanes({ facets, clear, sort, layout }: Filters & { sort?: ReactNode; layout?: ReactNode }) {
  const id = useId();
  const [picked, pick] = useState("");
  const fields = [
    ...facets.map(({ key, label, chosen }) => ({ key, label, count: chosen.length })),
    ...(sort ? [{ key: "sort", label: "Sort", count: 0 }] : []),
  ];
  const current = fields.find((f) => f.key === picked) ?? fields[0];
  const facet = facets.find((f) => f.key === current?.key);
  function move(e: KeyboardEvent<HTMLDivElement>) {
    const at = fields.findIndex((f) => f.key === current?.key);
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: fields.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = (to + fields.length) % fields.length;
    pick(fields[next]!.key);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  }
  return (
    <>
      <div className="filter-panes" data-sort={!!sort}>
        <div
          className="filter-fields"
          role="tablist"
          aria-label="Fields"
          aria-orientation="vertical"
          onKeyDown={move}
        >
          {fields.map(({ key, label, count }) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={id + key}
              aria-selected={key === current?.key}
              aria-controls={id}
              tabIndex={key === current?.key ? 0 : -1}
              onClick={() => pick(key)}
            >
              {label}
              {count > 0 && <b>{count}</b>}
            </button>
          ))}
        </div>
        {current && (
          <div
            // A new field starts at the top of its list.
            key={current.key}
            className="filter-choices"
            role="tabpanel"
            id={id}
            aria-labelledby={id + current.key}
          >
            {facet
              ? facet.choices.map(({ value, label }) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={facet.chosen.includes(value)}
                      onChange={() => facet.toggle(value)}
                    />
                    {label}
                  </label>
                ))
              : sort}
          </div>
        )}
      </div>
      <div className="filter-footer">
        <button type="button" className="activity-link" disabled={!filterCount(facets)} onClick={clear}>
          Clear all
        </button>
        {layout}
      </div>
    </>
  );
}

export function FilterMenu(props: Filters) {
  return (
    <ViewMenu
      label="Filter"
      text="Filter"
      icon={<ListFilter size={16} />}
      count={filterCount(props.facets)}
      menuClass="filter-window"
    >
      <FilterPanes {...props} />
    </ViewMenu>
  );
}

/** The same window behind the icon in the Library's search, with sorting and layout. */
export function LibraryMenu({
  icon,
  ...props
}: Filters & { icon: ReactNode; sort: ReactNode; layout: ReactNode }) {
  return (
    <ViewMenu
      label="Filter and sort"
      icon={icon}
      count={filterCount(props.facets)}
      className="icon library-options"
      menuClass="filter-window"
    >
      <FilterPanes {...props} />
    </ViewMenu>
  );
}
