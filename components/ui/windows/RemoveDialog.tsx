"use client";

import type { ReactNode } from "react";
import { Dialog } from "./Dialog";
import { useTask } from "../hooks/useTask";

export function RemoveDialog({
  name,
  verb = "Remove",
  busy,
  blocked,
  close,
  remove,
  children,
}: {
  name: string;
  verb?: "Remove" | "Delete";
  busy: boolean;
  blocked?: boolean;
  close: () => void;
  remove: () => Promise<void>;
  children?: ReactNode;
}) {
  const { busy: removing, error, run } = useTask();
  const waiting = busy || removing;
  return (
    <Dialog
      title={verb + " " + name + "?"}
      onClose={() => {
        if (!waiting) close();
      }}
    >
      <div className="form" aria-busy={waiting}>
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="outline-new" data-autofocus disabled={waiting} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="danger confirm-delete"
            disabled={waiting || blocked}
            onClick={() => void run(remove, "Couldn’t remove this. Try again.")}
          >
            {verb}
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
