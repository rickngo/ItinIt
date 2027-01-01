import { useState } from "react";
import { LogOut } from "lucide-react";
import { type Account, saveAccountSettings, savePhoto, signOut } from "@/lib/cloud";
import { type useAppearance, usePreview } from "../planner/layout/Appearance";
import { squarePhoto } from "@/lib/photo";
import { useTask } from "../ui/hooks/useTask";
import { Dialog } from "../ui/windows/Dialog";
import { DeleteAccount } from "./DeleteAccount";
import { ProfileAppearance } from "./ProfileAppearance";
import { ProfileNames } from "./ProfileNames";
import { ProfilePhoto } from "./ProfilePhoto";
import { namesOf, sameNames, saveNames } from "./saveProfile";
import type { TripsStore } from "./useTrips";

export function Profile({
  account,
  store,
  appearance,
  close,
  done,
}: {
  account: Account;
  store: TripsStore;
  appearance: ReturnType<typeof useAppearance>;
  close: () => void;
  done: () => void;
}) {
  const [names, setNames] = useState(() => namesOf(account));
  const [picked, pick] = useState<string | null>();
  const photo = picked === undefined ? store.photos.own : (picked ?? undefined);
  const [deleting, setDeleting] = useState(false);
  const [status, report] = useState("");
  const { busy, error, run } = useTask();
  const named = !!names.first.trim();
  const renamed = !sameNames(names, account);
  const { keep, preferences } = appearance;
  const changed = renamed || appearance.changed || picked !== undefined;
  usePreview(appearance);
  function start(status: string, action: () => Promise<void>) {
    report(status);
    void run(action, "Check your connection and try again.");
  }
  async function save() {
    if (picked !== undefined) {
      await savePhoto(picked);
      await store.photos.load();
      pick(undefined);
    }
    if (appearance.changed) {
      store.keepSettings(await saveAccountSettings(preferences));
      keep();
    }
    if (renamed) await saveNames(account, names, store);
    done();
  }
  async function leave() {
    await signOut();
    window.location.replace("/");
  }
  if (deleting)
    return (
      <DeleteAccount
        account={account}
        trips={store.trips ?? []}
        refresh={async () => store.apply(await store.reload())}
        close={() => setDeleting(false)}
      />
    );
  return (
    <Dialog
      title="Profile"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="form traveler-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (named && changed) start("Saving…", save);
        }}
      >
        <div className="traveler-body">
          <div className="profile-person">
            <ProfilePhoto
              name={names.preferred.trim() || names.first}
              email={account.email}
              photo={photo}
              busy={busy}
              choose={(file) => start("Opening…", async () => pick(await squarePhoto(file)))}
              remove={() => pick(store.photos.own ? null : undefined)}
            />
            <button
              type="button"
              className="activity-link"
              disabled={busy || changed}
              onClick={() => start("Signing out…", leave)}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
          <ProfileNames
            names={names}
            change={(update) => setNames((now) => ({ ...now, ...update }))}
            disabled={busy}
          />
          <ProfileAppearance appearance={appearance} disabled={busy} />
        </div>
        <footer>
          {busy && <span role="status">{status}</span>}
          {error && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          <button
            type="button"
            className="danger footer-leading"
            disabled={busy || changed}
            onClick={() => setDeleting(true)}
          >
            Delete account
          </button>
          <button className="outline-new" type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !changed || !named}>
            Save changes
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
