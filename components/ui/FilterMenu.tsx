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
 * fields never changes the window's size.
 */
function FilterPanes({ facets, clear, layout }: Filters & { layout?: ReactNode }) {
  const id = useId();
  const [picked, pick] = useState("");
  const current = facets.find((f) => f.key === picked) ?? facets[0];
  function move(e: KeyboardEvent<HTMLDivElement>) {
    const at = facets.findIndex((f) => f.key === current?.key);
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: facets.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = (to + facets.length) % facets.length;
    pick(facets[next]!.key);
    e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  }
  return (
    <>
      <div className="filter-panes">
        <div
          className="filter-fields"
          role="tablist"
          aria-label="Fields"
          aria-orientation="vertical"
          onKeyDown={move}
        >
          {facets.map(({ key, label, chosen }) => (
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
              {chosen.length > 0 && <b>{chosen.length}</b>}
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
            {current.choices.map(({ value, label }) => (
              <label key={value}>
                <input
                  type="checkbox"
                  checked={current.chosen.includes(value)}
                  onChange={() => current.toggle(value)}
                />
                {label}
              </label>
            ))}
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

/** The Library shows only the icon in its search, and keeps its layout switch in the window. */
export function FilterMenu({
  compact = false,
  ...props
}: Filters & { compact?: boolean; layout?: ReactNode }) {
  return (
    <ViewMenu
      label="Filter"
      text={compact ? undefined : "Filter"}
      icon={<ListFilter size={16} aria-hidden="true" />}
      count={filterCount(props.facets)}
      className={compact ? "icon library-option" : undefined}
      menuClass="filter-window"
    >
      <FilterPanes {...props} />
    </ViewMenu>
  );
}
