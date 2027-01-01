import { type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode, useId } from "react";
import type { LucideIcon } from "lucide-react";
import type { Peek } from "./usePeek";

export type ParentLabel = { title: string; icon: LucideIcon; hint: string };

function CollapsedParent({ id, label, peek }: { id: string; label: ParentLabel; peek: Peek }) {
  const { button, lifted, preview } = peek;
  const { title, icon: Icon, hint } = label;
  return (
    <button
      ref={button}
      type="button"
      aria-label={"Details for " + title}
      data-hint={hint}
      aria-expanded={lifted}
      aria-controls={id}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) preview();
      }}
    >
      <Icon size={14} aria-hidden="true" />
    </button>
  );
}

export function ParentHeader({
  label,
  height,
  space,
  peek,
  drag,
  press,
  children,
}: {
  label: ParentLabel;
  height: number;
  space: number;
  peek: Peek;
  drag: HTMLAttributes<HTMLElement>;
  press?: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  const id = useId();
  const { empty, measured, collapsed, lifted, edge, heading, pin, toggle } = peek;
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
        {collapsed && <CollapsedParent id={id} label={label} peek={peek} />}
      </div>
      <div className="ag-parent-top" style={{ height: empty ? "100%" : space }}>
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
      </div>
    </>
  );
}
