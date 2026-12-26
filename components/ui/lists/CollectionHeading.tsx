import type { DragEventHandler, ReactNode } from "react";
import { Plus } from "lucide-react";
import type { AnchoredWindow } from "../hooks/useAnchoredWindow";

type HeadingProps = {
  title: string;
  action: string;
  disabled: boolean;
  create: (() => void) | AnchoredWindow;
  children?: ReactNode;
};

const opening = (create: HeadingProps["create"]) =>
  typeof create === "function" ? { onClick: create } : { style: create.style, ...create.button };

export function CollectionHeading({ title, action, disabled, create, children }: HeadingProps) {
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
        {...opening(create)}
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
  create,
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
      {...opening(create)}
      {...(createMenu ? { popoverTarget: "library-create", onClick: undefined } : {})}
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
