"use client";

import { useState } from "react";
import { type nightInfo, stayWord } from "@/lib/accommodation";
import { formatDate, type NightOverride } from "@/lib/model";
import { DetailWindow } from "../ui/DetailLine";
import { message } from "../ui/message";

export type NightStatus = NightOverride["status"] | "";

/** Says what a night without a stay is. */
export function NightWindow({
  day,
  info,
  whose,
  save,
  close,
}: {
  day: string;
  info: ReturnType<typeof nightInfo>;
  /** Whose night this is, when there are several travelers. */
  whose?: string;
  save: (status: NightStatus, reason: string) => Promise<void>;
  close: () => void;
}) {
  const [status, setStatus] = useState<NightStatus>(
    info.override?.status ?? (info.leg ? "" : "No accommodation needed"),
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
        // The answer it suggests only counts once somebody agrees to it.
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
            setStatus(event.target.value as NightStatus);
          }}
        >
          <option value="">Automatic · {stayWord(info.automatic)}</option>
          <option value="No accommodation needed">{stayWord("No accommodation needed")}</option>
          <option value="Needs accommodation">{stayWord("Needs accommodation")}</option>
          <option>In transit</option>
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
