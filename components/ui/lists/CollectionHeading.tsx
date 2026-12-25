import type { DragEventHandler, ReactNode } from "react";
import { Plus } from "lucide-react";

type HeadingProps = {
  title: string;
  action: string;
  disabled: boolean;
  onCreate: () => void;
  children?: ReactNode;
};

export function CollectionHeading({ title, action, disabled, onCreate, children }: HeadingProps) {
  return (
    <header className="shelf-heading collection-heading">
      <div className="collection-title">
        <h2>{title}</h2>
      </div>
      <button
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
  action,
  disabled,
  onCreate,
  onDragStart,
  typePicker,
  search,
  options,
  createMenu,
}: Omit<HeadingProps, "title"> & {
  typePicker?: ReactNode;
  search: ReactNode;
  options?: ReactNode;
  createMenu?: ReactNode;
  onDragStart?: DragEventHandler<HTMLButtonElement>;
}) {
  const add = (
    <button
      type="button"
      className="icon add-button sidebar-add"
      aria-label={action}
      data-hint={action}
      disabled={disabled}
      onClick={createMenu ? undefined : onCreate}
      popoverTarget={createMenu ? "library-create" : undefined}
      draggable={!!onDragStart && !disabled}
      onDragStart={onDragStart}
    >
      <Plus size={16} aria-hidden="true" />
    </button>
  );
  return (
    <>
      <header className="library-heading">
        {typePicker}
        {add}
        {createMenu}
      </header>
      <div className="library-search">
        {search}
        {options}
      </div>
    </>
  );
}
