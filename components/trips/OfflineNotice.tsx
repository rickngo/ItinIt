import { formatDate, formatTime, localEndpoint } from "@/lib/model";

export function OfflineNotice({ savedAt }: { savedAt: string }) {
  const saved = localEndpoint({
    instant: savedAt,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
  return (
    <>
      <strong>Offline</strong> Read-only copy from {formatDate(saved.date)}, {formatTime(saved.time)}.
    </>
  );
}
