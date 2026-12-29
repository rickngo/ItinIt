import type { Design } from "@/lib/accountSettings";
import { formatDate, formatTime, localEndpoint } from "@/lib/model";
import type { OfflineCopy } from "@/lib/offline";
import { TripToRead } from "./TripToRead";

export function OfflineTrip({ copy, design }: { copy: OfflineCopy; design: Design }) {
  const saved = localEndpoint({
    instant: copy.savedAt,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
  return (
    <TripToRead
      account={copy.account.id}
      cloudTrip={copy.cloudTrip}
      design={design}
      notice={
        <>
          <strong>Offline</strong> Read-only copy from {formatDate(saved.date)}, {formatTime(saved.time)}.
        </>
      }
    />
  );
}
