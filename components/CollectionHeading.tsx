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
  typePicker,
  search,
  options,
  entry,
  createMenu,
}: HeadingProps & {
  drawer: boolean;
  typePicker?: ReactNode;
  search: ReactNode;
  options?: ReactNode;
  entry?: ReactNode;
  createMenu?: ReactNode;
  creating?: boolean;
  onExpand: () => void;
  onDragStart?: DragEventHandler<HTMLButtonElement>;
}) {
  const add = !creating && (
    <button
      ref={buttonRef}
      type="button"
      className={drawer ? "primary sidebar-add" : "icon sidebar-add"}
      aria-label={action}
      disabled={disabled}
      onClick={createMenu ? undefined : onCreate}
      popoverTarget={createMenu ? "library-create" : undefined}
      draggable={!!onDragStart && !disabled}
      onDragStart={onDragStart}
    >
      <Plus size={drawer ? 16 : 18} aria-hidden="true" />{drawer && " " + action}
    </button>
  );
  return drawer ? (
    <>
      <div className="shelf-heading">
        <h2>{title}</h2>
        <div className="shelf-actions">
          <button type="button" className="icon" aria-label={"Expand " + title} onClick={onExpand}>
            <Maximize2 size={15} />
          </button>
          <span className="hint" aria-hidden="true">Expand</span>
        </div>
      </div>
      {add}
      {entry}
      {search}
    </>
  ) : (
    <>
      <header className="library-heading">
        {typePicker}
        {add}
        {add && <span className="hint" aria-hidden="true">{action}</span>}
        {createMenu}
      </header>
      {entry}
      <div className="library-search">
        {search}
        {options}
      </div>
    </>
  );
}
