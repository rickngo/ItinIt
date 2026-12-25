"use client";

import { type ReactNode, useState } from "react";
import { message } from "./message";
import { Dialog } from "./Dialog";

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
  const [error, setError] = useState("");
  return (
    <Dialog
      title={verb + " " + name + "?"}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="form" aria-busy={busy}>
        {children}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="outline-new" data-autofocus disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            className="danger confirm-delete"
            disabled={busy || blocked}
            onClick={async () => {
              setError("");
              try {
                await remove();
              } catch (e) {
                setError(message(e, "Couldn’t remove this. Try again."));
              }
            }}
          >
            {verb}
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
