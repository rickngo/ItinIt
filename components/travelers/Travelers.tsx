"use client";

import { useState } from "react";
import { CloudConflictError, type CloudTrip } from "@/lib/cloud";
import type { Traveler, TravelerAction, Trip } from "@/lib/model";
import { EditConflict } from "@/lib/planning";
import { AccountLinks } from "../trips/AccountLinks";
import { useTask } from "../ui/hooks/useTask";
import { ChooseCompany } from "./ChooseCompany";
import { DeleteTraveler } from "./DeleteTraveler";
import { ChooseTraveler, JoinAsNewTraveler } from "./JoinTraveler";
import { HelpPlanOnly, SwitchTraveler, UnlinkAccount } from "./LinkQuestions";
import { ManageTravelers } from "./ManageTravelers";
import type { TravelerScreen, TravelerView } from "./TravelerDialog";

type Props = {
  trip: Trip;
  cloudTrip: CloudTrip;
  accountName?: string;
  first?: TravelerView;
  refresh: () => Promise<void>;
  busy: boolean;
  close: () => void;
  saveGuests: (next: Trip) => Promise<void>;
  change: (action: TravelerAction) => Promise<void>;
  goWith: (next: Trip) => Promise<void>;
};

export function Travelers({
  trip,
  cloudTrip,
  accountName = "",
  first = "manage",
  refresh,
  busy,
  close,
  saveGuests,
  change,
  goWith,
}: Props) {
  const [view, setView] = useState<TravelerView>(first);
  const [person, choose] = useState<Traveler>();
  const [returnTo, setReturnTo] = useState<string>();
  const task = useTask();
  const me = trip.travelers.find((t) => t.id === cloudTrip.access.selfId);
  const available = trip.travelers.filter((t) => !cloudTrip.access.linkedIds.includes(t.id));
  const joining = first === "join";
  const arriving = first === "company" && !!me;
  const choosing = joining && !me && available.length ? "join" : "manage";
  const home = arriving ? "company" : choosing;
  const locked = busy || task.busy;

  function show(next: TravelerView, about?: Traveler) {
    setReturnTo(next === "manage" || next === "join" ? view + (person?.id ?? "") : undefined);
    task.clearError();
    choose(about);
    setView(next);
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    await task.run(async () => {
      try {
        await action();
      } catch (e) {
        if (!(e instanceof CloudConflictError || e instanceof EditConflict)) throw e;
        show(home);
        throw Error("The trip or traveler link changed. Check the latest travelers and try again.");
      }
    }, "Couldn’t save. Try again.");
  }
  const submit = (action: TravelerAction) => void run(() => change(action));
  function cancel() {
    if (locked) return;
    if (view === "help" && !arriving) close();
    else if (view !== "join" && view !== "manage" && view !== "company") show(home);
    else if (joining || (arriving && cloudTrip.automatic)) submit({ action: "dismiss" });
    else close();
  }

  const { error } = task;
  const screen: TravelerScreen = { trip, cloudTrip, me, locked, error, returnTo, show, submit, run, cancel };
  if (view === "links" && cloudTrip.role === "owner")
    return (
      <AccountLinks
        cloudTrip={cloudTrip}
        busy={locked}
        error={error}
        clearError={task.clearError}
        cancel={cancel}
        apply={(id, account) => submit({ action: "assign", id, account })}
      />
    );
  if (view === "company" && me)
    return <ChooseCompany screen={screen} me={me} go={(plan) => void run(() => goWith(plan()))} />;
  if (view === "help" && me) return <HelpPlanOnly screen={screen} me={me} />;
  if (view === "join" && !me && available.length)
    return <ChooseTraveler screen={screen} available={available} accountName={accountName} />;
  if (view === "create") return <JoinAsNewTraveler screen={screen} accountName={accountName} />;
  if (view === "switch" && person && me) return <SwitchTraveler screen={screen} me={me} person={person} />;
  if (view === "unlink" && person) return <UnlinkAccount screen={screen} person={person} />;
  if (view === "delete" && person) return <DeleteTraveler screen={screen} person={person} />;
  return <ManageTravelers screen={screen} refresh={refresh} save={saveGuests} />;
}
