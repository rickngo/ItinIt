"use client";

import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";

export function Dialog({
  title,
  children,
  headerActions,
  onClose,
}: {
  title: string;
  children: ReactNode;
  headerActions?: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const backdropPressed = useRef(false);
  const heading = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    element.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => element.close();
  }, []);

  function outsideDialog(event: {
    target: EventTarget;
    currentTarget: HTMLDialogElement;
    clientX: number;
    clientY: number;
  }) {
    if (event.target !== event.currentTarget) return false;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape and the close button do the same.
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = outsideDialog(event);
      }}
      onClick={(event) => {
        if (backdropPressed.current && outsideDialog(event)) onClose();
        backdropPressed.current = false;
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <div className="dialog-header-actions">
          {headerActions}
          <button
            type="button"
            className="icon"
            aria-label="Close dialog"
            data-hint="Close"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
      </header>
      {children}
    </dialog>
  );
}
