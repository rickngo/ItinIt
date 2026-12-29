import { type ReactNode, useState } from "react";
import { attempt } from "@/lib/attempt";
import { type Closed, CloudConflictError, type CloudTrip, removeDamagedPlans } from "@/lib/cloud";
import type { Design } from "@/lib/accountSettings";
import type { DamagedPlan } from "@/lib/planning";
import { RemoveDialog } from "../ui/windows/RemoveDialog";
import { TripToRead } from "./TripToRead";
import type { TripsStore } from "./useTrips";

export type Trouble = NonNullable<CloudTrip["trouble"]>;

const lastVersion: Record<Closed, string> = {
  damaged: "This trip is damaged. This is the last version that could be read.",
  browser: "Update your browser to change this trip. It doesn’t know one of its time zones.",
  app: "ItinIt was updated. Reload the page to keep planning.",
};

function PlanDetails({ plan, named }: { plan: DamagedPlan; named: boolean }) {
  const rows: [string, string | undefined][] = [
    ["When", plan.when],
    ["Address", plan.address],
    ["Booking", plan.bookings.join("\n")],
    ["Notes", plan.notes],
  ];
  return (
    <>
      {named && <strong>{plan.title}</strong>}
      <dl className="offline-details">
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label} style={{ display: "contents" }}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </>
  );
}

function RemovePlans({
  entry,
  plans,
  store,
  close,
}: {
  entry: CloudTrip;
  plans: DamagedPlan[];
  store: TripsStore;
  close: () => void;
}) {
  const [only, ...others] = plans;
  async function remove() {
    store.begin();
    await attempt(
      async () => {
        const saved = await removeDamagedPlans(entry, plans);
        store.wrote(saved);
        store.setTrips((trips) => trips.map((t) => (t.trip.id === saved.trip.id ? saved : t)));
      },
      {
        failed: async (e) => {
          if (e instanceof CloudConflictError) store.apply(await store.reload({ only: [entry.trip.id] }));
          throw e;
        },
        done: () => store.settle(),
      },
    );
  }
  return (
    <RemoveDialog
      name={others.length ? plans.length + " damaged plans" : only!.title}
      busy={false}
      close={close}
      remove={remove}
    >
      <p>
        Copy what you need first. This can’t be undone.
        {plans.some((plan) => plan.bookings.length) && " Bookings won’t be canceled."}
      </p>
      {plans.map((plan) => (
        <PlanDetails key={plan.id} plan={plan} named={others.length > 0} />
      ))}
    </RemoveDialog>
  );
}

function damagedNames(plans: DamagedPlan[]) {
  if (plans.length > 2) return plans.length + " plans are damaged.";
  return (
    plans.map((plan) => "“" + plan.title + "”").join(" and ") + (plans[1] ? " are" : " is") + " damaged."
  );
}

export function DamagedTrip({
  entry,
  trouble,
  account,
  design,
  store,
  openTrips,
}: {
  entry: CloudTrip;
  trouble: Trouble;
  account: string;
  design: Design;
  store: TripsStore;
  openTrips: () => void;
}) {
  const [removing, setRemoving] = useState(false);
  const plans = "plans" in trouble ? trouble.plans : undefined;
  let explanation: ReactNode;
  if ("plans" in trouble)
    explanation = `${damagedNames(trouble.plans)} Remove ${trouble.plans[1] ? "them" : "it"} to keep planning.`;
  else explanation = lastVersion[trouble.reason];
  return (
    <>
      <TripToRead
        account={account}
        entry={entry}
        design={design}
        notice={
          <>
            <span>
              <strong>Read-only</strong> {explanation}
            </span>
            {plans && (
              <button className="outline-new" onClick={() => setRemoving(true)}>
                Remove…
              </button>
            )}
          </>
        }
      >
        <button className="outline-new" onClick={openTrips}>
          My trips
        </button>
      </TripToRead>
      {removing && plans && (
        <RemovePlans entry={entry} plans={plans} store={store} close={() => setRemoving(false)} />
      )}
    </>
  );
}
