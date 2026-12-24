import type { DragEventHandler, ReactNode, Ref } from "react";
import { Plus } from "lucide-react";

type HeadingProps = {
  title: string;
  action: string;
  disabled: boolean;
  onCreate: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
  children?: ReactNode;
};

export function CollectionHeading({ title, action, disabled, onCreate, buttonRef, children }: HeadingProps) {
  return (
    <header className="shelf-heading collection-heading">
      <div className="collection-title">
        <h2>{title}</h2>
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
  action,
  disabled,
  onCreate,
  buttonRef,
  creating,
  onDragStart,
  typePicker,
  search,
  options,
  entry,
  createMenu,
}: Omit<HeadingProps, "title"> & {
  typePicker?: ReactNode;
  search: ReactNode;
  options?: ReactNode;
  entry?: ReactNode;
  createMenu?: ReactNode;
  creating?: boolean;
  onDragStart?: DragEventHandler<HTMLButtonElement>;
}) {
  const add = (
    <button
      ref={buttonRef}
      type="button"
      className="icon add-button sidebar-add"
      aria-label={action}
      data-hint={action}
      disabled={disabled || creating}
      onClick={createMenu ? undefined : onCreate}
      popoverTarget={createMenu ? "library-create" : undefined}
      draggable={!!onDragStart && !disabled && !creating}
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
