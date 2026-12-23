import { type CSSProperties, type ReactNode, useId } from "react";
import { ChevronDown, LayoutGrid, List } from "lucide-react";

/** One button and its pop-up, so filters and display choices never push the list down. */
export function ViewMenu({
  label,
  icon,
  text,
  count = 0,
  choice = "",
  className = "outline-new",
  hint = label + (choice && ": " + choice),
  menuClass = "",
  children,
}: {
  label: string;
  /** What a button without words shows on hover. */
  hint?: string;
  icon: ReactNode;
  text?: string;
  count?: number;
  /** What is chosen, shown after the name. */
  choice?: string;
  className?: string;
  /** Adds to the pop-up’s own look. */
  menuClass?: string;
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
        data-hint={text ? undefined : hint}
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
      <div
        popover="auto"
        id={id}
        className={"view-menu " + menuClass}
        style={anchor}
        role="group"
        aria-label={label}
      >
        {children}
      </div>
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
    <div className="toggle" role="group" aria-label="Layout">
      <button
        type="button"
        aria-label="List view"
        data-hint="List"
        aria-pressed={view === "list"}
        onClick={() => change("list")}
      >
        <List size={16} />
      </button>
      <button
        type="button"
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
