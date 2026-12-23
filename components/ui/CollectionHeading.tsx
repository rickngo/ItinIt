import type { DragEventHandler, ReactNode, Ref } from "react";
import { Maximize2, Plus } from "lucide-react";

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
}: HeadingProps & { count?: number | string }) {
  return (
    <header className="shelf-heading collection-heading">
      <div className="collection-title">
        <h2>{title}</h2>
        {count !== undefined && <span className="count">{count}</span>}
      </div>
      <button
        ref={buttonRef}
        type="button"
        className="icon add-button library-new"
        aria-label={action}
        data-hint={action}
        disabled={disabled}
        onClick={onCreate}
      >
        <Plus size={16} aria-hidden="true" />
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
  const add = (
    <button
      ref={buttonRef}
      type="button"
      className={drawer ? "primary sidebar-add" : "icon add-button sidebar-add"}
      aria-label={action}
      data-hint={action}
      disabled={disabled || creating}
      onClick={createMenu ? undefined : onCreate}
      popoverTarget={createMenu ? "library-create" : undefined}
      draggable={!!onDragStart && !disabled && !creating}
      onDragStart={onDragStart}
    >
      <Plus size={16} aria-hidden="true" />
      {drawer && " " + action}
    </button>
  );
  return drawer ? (
    <>
      <div className="shelf-heading">
        <h2>{title}</h2>
        <div className="shelf-actions">
          <button
            type="button"
            className="icon"
            aria-label={"Expand " + title}
            data-hint="Expand"
            onClick={onExpand}
          >
            <Maximize2 size={16} />
          </button>
        </div>
      </div>
      {add}
      {entry || search}
    </>
  ) : (
    <>
      <header className="library-heading">
        {typePicker}
        {add}
        {createMenu}
      </header>
      <div className="library-search">
        {entry || (
          <>
            {search}
            {options}
          </>
        )}
      </div>
    </>
  );
}
