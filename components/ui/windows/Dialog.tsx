"use client";

import { type ReactNode, useId, useRef } from "react";
import { X } from "lucide-react";
import { LitFeedback } from "../../feedback/LitFeedback";
import { PressArea } from "../PressArea";

function openDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
  return () => dialog.close();
}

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
  const backdropPressed = useRef(false);
  const heading = useId();

  function outsideDialog(event: {
    target: EventTarget;
    currentTarget: Element;
    clientX: number;
    clientY: number;
  }) {
    if (event.target !== event.currentTarget) return false;
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }

  return (
    <PressArea
      as="dialog"
      ref={openDialog}
      className="sheet dialog"
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onPointerDown={(event) => {
        backdropPressed.current = outsideDialog(event);
      }}
      onPress={(event) => {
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
      <LitFeedback covers="every header" />
    </PressArea>
  );
}
