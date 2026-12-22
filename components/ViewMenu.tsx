import { useId, type CSSProperties, type ReactNode } from "react";

/** One button and its pop-up, so filters and display choices never push the list down. */
export function ViewMenu({
  label,
  icon,
  text,
  count = 0,
  className = "outline-new",
  children,
}: {
  label: string;
  icon: ReactNode;
  text?: string;
  count?: number;
  className?: string;
  children: ReactNode;
}) {
  const id = "view-menu-" + useId().replace(/\W/g, "");
  const anchor = { "--menu-anchor": "--" + id } as CSSProperties;
  return (
    <>
      <button
        type="button"
        className={className + " view-menu-button ag-hint"}
        style={anchor}
        popoverTarget={id}
        aria-label={label + (count ? " · " + count : "")}
        data-hint={text ? undefined : label}
        data-active={count > 0}
      >
        {icon}
        {text}
        {count > 0 && <span aria-hidden="true">{count}</span>}
      </button>
      <div popover="auto" id={id} className="view-menu" style={anchor} role="group" aria-label={label}>
        {children}
      </div>
    </>
  );
}
