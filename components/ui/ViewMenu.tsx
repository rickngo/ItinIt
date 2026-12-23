import { type CSSProperties, type ReactNode, useId, useState } from "react";
import { ChevronDown, LayoutGrid, List, ListFilter } from "lucide-react";

/** One button and its pop-up, so filters and display choices never push the list down. */
export function ViewMenu({
  label,
  icon,
  text,
  count = 0,
  choice = "",
  className = "outline-new",
  children,
}: {
  label: string;
  icon: ReactNode;
  text?: string;
  count?: number;
  /** What is chosen, shown after the name. */
  choice?: string;
  className?: string;
  children: ReactNode;
}) {
  const id = "view-menu-" + useId().replace(/\W/g, "");
  const anchor = { "--menu-anchor": "--" + id } as CSSProperties;
  return (
    <>
      <button
        type="button"
        className={className + " view-menu-button"}
        style={anchor}
        popoverTarget={id}
        aria-label={label + (count ? " · " + count : "") + (choice && ": " + choice)}
        data-hint={text ? undefined : label}
        data-active={count > 0 || !!choice}
      >
        {icon}
        {text && <span className="view-menu-text">{choice ? text + ": " + choice : text}</span>}
        {count > 0 && (
          <span className="view-menu-count" aria-hidden="true">
            {count}
          </span>
        )}
        {text && <ChevronDown className="view-menu-arrow" size={14} aria-hidden="true" />}
      </button>
      <div popover="auto" id={id} className="view-menu" style={anchor} role="group" aria-label={label}>
        {children}
      </div>
    </>
  );
}

export type FacetList = {
  key: string;
  label: string;
  choices: { value: string; label: string }[];
  chosen: string[];
  toggle: (value: string) => void;
}[];

/** Every filter as a row that opens in place, with what is chosen beside its name. */
export function Facets({ facets, clear }: { facets: FacetList; clear: () => void }) {
  const group = useId();
  return (
    <>
      {facets.map(({ key, label, choices, chosen, toggle }) => (
        <details key={key} name={group}>
          <summary className="library-view-row">
            <span>{label}</span>
            <b>
              {chosen.length > 1
                ? chosen.length + " selected"
                : chosen.length
                  ? choices.find((c) => c.value === chosen[0])?.label
                  : "All"}
            </b>
          </summary>
          <div className="library-facet" role="group" aria-label={label}>
            <FacetChoices choices={choices} chosen={chosen} toggle={toggle} />
          </div>
        </details>
      ))}
      <button
        type="button"
        className="activity-link"
        disabled={!facets.some((f) => f.chosen.length)}
        onClick={clear}
      >
        Clear all
      </button>
    </>
  );
}

function FacetChoices({ choices, chosen, toggle }: Pick<FacetList[number], "choices" | "chosen" | "toggle">) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      {choices.slice(0, expanded ? undefined : 6).map(({ value, label }) => (
        <label key={value}>
          <input type="checkbox" checked={chosen.includes(value)} onChange={() => toggle(value)} />
          {label}
        </label>
      ))}
      {choices.length > 6 && (
        <button
          type="button"
          className="activity-link"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show fewer" : "Show all " + choices.length}
        </button>
      )}
    </>
  );
}

/** List or cards, the same switch on every tab. */
export function LayoutToggle({
  view,
  change,
}: {
  view: "list" | "cards";
  change: (view: "list" | "cards") => void;
}) {
  return (
    <div className="tools" role="group" aria-label="Layout">
      <button
        type="button"
        className="tool"
        aria-label="List view"
        data-hint="List"
        aria-pressed={view === "list"}
        onClick={() => change("list")}
      >
        <List size={16} />
      </button>
      <button
        type="button"
        className="tool"
        aria-label="Card view"
        data-hint="Cards"
        aria-pressed={view === "cards"}
        onClick={() => change("cards")}
      >
        <LayoutGrid size={16} />
      </button>
    </div>
  );
}

export function FilterMenu(props: { facets: FacetList; clear: () => void }) {
  const count = props.facets.reduce((sum, f) => sum + f.chosen.length, 0);
  return (
    <ViewMenu label="Filter" text="Filter" icon={<ListFilter size={16} />} count={count}>
      <Facets {...props} />
    </ViewMenu>
  );
}
