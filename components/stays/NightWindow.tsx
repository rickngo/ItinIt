"use client";

import { useState } from "react";
import { type nightInfo } from "@/lib/stays";
import { formatDate, type NightOverride } from "@/lib/model";
import { DetailWindow } from "../ui/windows/DetailWindow";
import { message } from "../ui/message";
import { chosen } from "../ui/fields/chosen";

const nightStatuses = [
  "No stay needed",
  "No stay yet",
  "In transit",
] as const satisfies NightOverride["status"][];
const statusChoices = ["", ...nightStatuses] as const;
export type NightStatus = (typeof statusChoices)[number];

export function NightWindow({
  day,
  info,
  whose,
  save,
  close,
}: {
  day: string;
  info: ReturnType<typeof nightInfo>;
  whose?: string;
  save: (status: NightStatus, reason: string) => Promise<void>;
  close: () => void;
}) {
  const [status, setStatus] = useState<NightStatus>(
    info.override?.status ?? (info.leg ? "" : "No stay needed"),
  );
  const [reason, setReason] = useState(info.override?.reason ?? "");
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  return (
    <DetailWindow
      label="Night without a stay"
      dirty={dirty}
      error={error}
      close={close}
      done={async (_, leaving) => {
        if (leaving && !dirty) return close();
        setError("");
        try {
          await save(status, reason);
        } catch (e) {
          setError(message(e, "Couldn’t save this night. Try again."));
        }
      }}
    >
      <label>
        {[formatDate(day, { weekday: "short", month: "short", day: "numeric" }), whose]
          .filter(Boolean)
          .join(" · ")}
        <select
          value={status}
          onChange={(event) => {
            setDirty(true);
            setStatus(chosen(event, statusChoices));
          }}
        >
          <option value="">Automatic · {info.automatic}</option>
          {nightStatuses.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        Explanation
        <input
          placeholder="Optional"
          disabled={!status}
          value={reason}
          onChange={(event) => {
            setDirty(true);
            setReason(event.target.value);
          }}
        />
      </label>
    </DetailWindow>
  );
}
