import { type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode, useId } from "react";
import type { LucideIcon } from "lucide-react";
import type { Peek } from "./usePeek";

export function ParentHeader({
  title,
  icon: Icon,
  iconLabel,
  height,
  peek,
  drag,
  press,
  children,
}: {
  title: string;
  icon: LucideIcon;
  iconLabel: string;
  height: number;
  peek: Peek;
  drag: HTMLAttributes<HTMLElement>;
  press?: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  const id = useId();
  const { empty, measured, collapsed, lifted, button, edge, heading, pin, preview, toggle } = peek;
  return (
    <>
      {lifted && (
        <div
          className="ag-parent-frame"
          aria-hidden="true"
          style={{ "--parent-lift": measured + "px" } as CSSProperties}
        />
      )}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- The button inside does the same. */}
      <div className="ag-parent-edge" {...edge} onClick={press ?? toggle}>
        <div className="ag-parent-grip" {...drag} />
        {collapsed && (
          <button
            ref={button}
            type="button"
            aria-label={"Details for " + title}
            data-hint={iconLabel}
            aria-expanded={lifted}
            aria-controls={id}
            onFocus={(event) => {
              // A press opens the activity, so the card only grows for the keyboard and the mouse.
              if (event.target.matches(":focus-visible")) preview();
            }}
          >
            <Icon size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <div
        id={id}
        {...heading}
        className="ag-parent-heading"
        data-collapsed={collapsed}
        data-lifted={lifted}
        data-compact={empty && height < measured}
        data-single-line={empty && height < 24}
        inert={collapsed && !lifted}
        onClickCapture={(event) => {
          if (collapsed && (event.target as Element).closest(".ag-suggestions-toggle")) pin();
        }}
      >
        {children}
      </div>
    </>
  );
}
