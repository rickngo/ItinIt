"use client";

import { useState } from "react";
import { askedViewLink } from "@/lib/address";
import { readViewCopy } from "@/lib/viewCopy";
import { useReconnect } from "../ui/hooks/useReconnect";
import { OfflineNotice } from "./OfflineNotice";
import SharedAgenda from "./SharedAgenda";
import { Unavailable } from "./WelcomePage";

const reload = () => window.location.reload();

async function reloadOnceAnswered() {
  const answer = await fetch(window.location.href, { method: "HEAD" }).catch(() => null);
  if (answer && answer.status < 500) reload();
}

export function OfflineViewLink() {
  const [copy] = useState(() => readViewCopy(askedViewLink()));
  useReconnect(() => void reloadOnceAnswered(), !!copy);
  if (copy)
    return <SharedAgenda itinerary={copy.itinerary} notice={<OfflineNotice savedAt={copy.savedAt} />} />;
  return (
    <Unavailable title="The itinerary didn’t load" message="Please try again in a moment." retry={reload} />
  );
}
