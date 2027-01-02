import { useState } from "react";
import type { Design } from "@/lib/accountSettings";
import { askedPlace, setAddress } from "@/lib/address";
import type { OfflineCopy } from "@/lib/offline";
import { OfflineNotice } from "./OfflineNotice";
import { TripToRead } from "./TripToRead";
import { Welcome } from "./WelcomePage";

function OtherTripOffline({ title, open }: { title: string; open: () => void }) {
  return (
    <Welcome>
      <h1>You can’t open this trip offline</h1>
      <p>Only the last trip you opened is kept on this device.</p>
      <button className="primary" onClick={open}>
        Open {title}
      </button>
    </Welcome>
  );
}

export function OfflineTrip({ copy, design }: { copy: OfflineCopy; design: Design }) {
  const { account, cloudTrip, savedAt } = copy;
  const { id, title } = cloudTrip.trip;
  const [asked, ask] = useState(() => askedPlace()?.trip ?? id);
  if (asked !== id)
    return (
      <OtherTripOffline
        title={title}
        open={() => {
          setAddress({ trip: id, section: "agenda" }, true);
          ask(id);
        }}
      />
    );
  return (
    <TripToRead
      account={account.id}
      cloudTrip={cloudTrip}
      design={design}
      notice={<OfflineNotice savedAt={savedAt} />}
    />
  );
}
