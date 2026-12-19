import { Maximize2, Plus } from "lucide-react";
import type { DragEventHandler, ReactNode, Ref } from "react";

type HeadingProps = {
  title: string;
  action: string;
  disabled: boolean;
  onCreate: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  children?: ReactNode;
};

export function CollectionHeading({
  title,
  action,
  disabled,
  onCreate,
  buttonRef,
  count,
  children,
}: HeadingProps & { count?: number }) {
  return (
    <header className="shelf-heading collection-heading">
      <h2>{title}</h2>
      {count !== undefined && <span className="count">{count}</span>}
      <button
        ref={buttonRef}
        type="button"
        className="primary library-new"
        disabled={disabled}
        onClick={onCreate}
      >
        <Plus size={16} aria-hidden="true" /> {action}
      </button>
      {children}
    </header>
  );
}

export function SidebarHeading({
  title,
  action,
  disabled,
  onCreate,
  buttonRef,
  drawer,
  creating,
  onExpand,
  onDragStart,
  children,
}: HeadingProps & {
  drawer: boolean;
  creating?: boolean;
  onExpand: () => void;
  onDragStart?: DragEventHandler<HTMLButtonElement>;
}) {
  const add = !creating && (
    <button
      ref={buttonRef}
      type="button"
      className="primary sidebar-add"
      disabled={disabled}
      onClick={onCreate}
      draggable={!!onDragStart && !disabled}
      onDragStart={onDragStart}
    >
      <Plus size={16} aria-hidden="true" /> {action}
    </button>
  );
  // The drawer puts its title and tools above the full-width create button.
  return (
    <>
      {!drawer && add}
      <div className="shelf-heading">
        <h2>{title}</h2>
        <div className="shelf-actions">
          {children}
          <button
            type="button"
            className="icon"
            aria-label={"Expand " + title}
            onClick={onExpand}
          >
            <Maximize2 size={15} />
          </button>
          <span className="hint" aria-hidden="true">
            Expand
          </span>
        </div>
      </div>
      {drawer && add}
    </>
  );
}
