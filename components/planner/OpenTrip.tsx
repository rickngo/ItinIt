"use client";

import { useState } from "react";
import { askedPlace, setAddress } from "@/lib/address";
import { ClosedTripPage, NoTrips, type StartProps, TripPart } from "../trips/StartPage";
import { MissingTrip } from "../trips/Welcome";
import { Planning } from "./Planning";
import type { PlannerProps } from "./usePlanner";

export function WithoutTrips(props: StartProps) {
  const { closed } = props.store;
  const trip = closed.find((t) => t.id === askedPlace()?.trip) ?? closed[0];
  if (!trip) return <NoTrips {...props} />;
  return <ClosedTripPage {...props} trip={trip} retry={props.store.open} />;
}

export function OpenTrip(props: PlannerProps) {
  const { account, appearance, cloud, store } = props;
  const [asked, ask] = useState(() => askedPlace()?.trip);
  const listed = [...cloud.map((c) => c.trip), ...store.closed];
  const missing = !!asked && !listed.some((t) => t.id === asked);
  if (asked && !missing) ask(undefined);
  if (missing) return <MissingTrip account={account} store={store} leave={() => ask(undefined)} />;
  const other = cloud.find((c) => c.trip.id !== askedPlace()?.trip)?.trip;
  return (
    <TripPart
      account={account}
      store={store}
      appearance={appearance}
      other={
        other && {
          title: other.title,
          open: async () => {
            await store.openTrip(other.id);
            setAddress({ trip: other.id, section: "agenda" }, true);
          },
        }
      }
    >
      <Planning {...props} />
    </TripPart>
  );
}
