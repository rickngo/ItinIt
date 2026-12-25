import type { ReactNode } from "react";
import type { CloudTrip } from "@/lib/cloud";
import type { Traveler, TravelerAction, Trip } from "@/lib/model";
import { Dialog } from "../ui/windows/Dialog";

export type TravelerView = "links" | "help" | "join" | "manage" | "create" | "switch" | "unlink" | "delete";

export type TravelerScreen = {
  trip: Trip;
  entry: CloudTrip;
  me?: Traveler;
  locked: boolean;
  error: string;
  /** The button that opened the screen before this one, which gets the focus back. */
  returnTo?: string;
  show: (view: TravelerView, person?: Traveler) => void;
  submit: (action: TravelerAction) => void;
  run: (action: () => Promise<void>) => Promise<void>;
  cancel: () => void;
};

export function TravelerDialog({
  screen: { cancel, error, locked },
  title,
  leave = "Cancel",
  action,
  extra,
  children,
}: {
  screen: TravelerScreen;
  title: string;
  leave?: string;
  action?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={cancel}>
      <div className="form traveler-form">
        <div className="traveler-body">{children}</div>
        <footer>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {extra}
          {locked && <span role="status">Saving…</span>}
          <button type="button" disabled={locked} onClick={cancel}>
            {leave}
          </button>
          {action}
        </footer>
      </div>
    </Dialog>
  );
}
