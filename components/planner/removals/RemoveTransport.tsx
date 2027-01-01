"use client";

import { periodLabel, type Transport, transportLeg } from "@/lib/model";
import { inspectLegs } from "../../transport/inspectLegs";
import { nightChanges } from "../../transport/nightChanges";
import { type LegDraft, savedLegs, transportName } from "../../transport/transportDraft";
import { RemoveDialog } from "../../ui/windows/RemoveDialog";
import type { Planner } from "../usePlanner";

export function RemoveTransport({
  view: { planningFor, travelerId, trip },
  saving: { busy },
  transport,
  name = transportName(savedLegs(trip, transport, travelerId)),
  left = [],
  close,
  remove,
}: Pick<Planner, "view" | "saving"> & {
  transport: Transport;
  name?: string;
  /** The legs that stay, when only one is removed. */
  left?: LegDraft[];
  close: () => void;
  remove: () => Promise<void>;
}) {
  const plans = inspectLegs(trip, left, planningFor.id).map((check) => check.plan);
  const removed = transport.legs.filter((leg) => !left.some((l) => l.id === leg.id));
  return (
    <RemoveDialog
      name={name}
      busy={busy}
      close={close}
      remove={async () => {
        close();
        await remove();
      }}
    >
      {nightChanges(trip, transport, plans).map((text) => (
        <p key={text}>{text}</p>
      ))}
      {removed.map((leg) => {
        const { booking, label, ticket } = transportLeg(trip, leg);
        return (
          booking && (
            <strong key={leg.id}>
              {[label, booking.reference, ticket && periodLabel(ticket, true)].filter(Boolean).join(" · ")} ·
              Your booking won’t be canceled.
            </strong>
          )
        );
      })}
    </RemoveDialog>
  );
}
