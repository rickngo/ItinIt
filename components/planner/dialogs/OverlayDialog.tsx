"use client";

import { type ReactNode, useState } from "react";
import { Check, LoaderCircle, Luggage, Palette as PaletteIcon, Plus } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import { clockFields, type Trip } from "@/lib/model";
import { eraseOffline } from "@/lib/offline";
import SplitEditor from "../../travelers/SplitEditor";
import { Travelers } from "../../travelers/Travelers";
import { EditTrip } from "../../trips/EditTrip";
import { NewTrip } from "../../trips/NewTrip";
import { Profile } from "../../trips/Profile";
import { RemoveTrip } from "../../trips/RemoveTrip";
import { Sharing } from "../../trips/Sharing";
import { Dialog } from "../../ui/windows/Dialog";
import { CategoryKey } from "../header/Legend";
import { useClosed } from "../../ui/hooks/useClosed";
import { useTask } from "../../ui/hooks/useTask";
import type { Overlay } from "./overlay";
import type { Planner } from "../usePlanner";

export function OverlayDialog({ planner, overlay }: { planner: Planner; overlay: Overlay }) {
  const {
    account,
    appearance,
    busy,
    cloudTrip,
    colors,
    editColors,
    open,
    persist,
    setActive,
    setResult,
    store,
    trip,
  } = planner;
  const close = () => {
    if (!busy) open(null);
  };
  switch (overlay.kind) {
    case "new":
      return (
        <NewTrip
          account={account}
          busy={busy}
          onClose={close}
          onSave={async (created) => {
            await persist(created, true);
            setActive(created.id);
            open(null);
          }}
        />
      );
    case "trip-settings":
      return (
        <Dialog title="Edit trip" onClose={close}>
          <TripSettings planner={planner} base={overlay.base} />
        </Dialog>
      );
    case "trips":
      return (
        <Dialog title="My trips" onClose={close}>
          <TripChoices planner={planner} />
        </Dialog>
      );
    case "share":
      return (
        <Dialog title="Share trip" onClose={close}>
          <Sharing
            key={trip.id}
            cloudTrip={cloudTrip}
            onRevoke={async () => store.apply(await store.reload({ only: [trip.id] }))}
          />
        </Dialog>
      );
    case "legend":
      return (
        <Dialog
          title="Legend"
          headerActions={
            <button className="outline-new" onClick={() => editColors(true)}>
              <PaletteIcon size={16} aria-hidden="true" /> Category colors
            </button>
          }
          onClose={close}
        >
          <div className="form">
            <CategoryKey colors={colors} />
          </div>
        </Dialog>
      );
    case "account":
      return (
        <Profile
          account={account}
          store={store}
          appearance={appearance}
          close={() => open(null)}
          done={() => {
            open(null);
            setResult("Profile saved");
          }}
        />
      );
    case "remove":
      return <Removal planner={planner} />;
    case "split":
      return <SeparatePlans planner={planner} overlay={overlay} />;
    case "travelers":
      return <TravelerList planner={planner} overlay={overlay} />;
  }
}

type OverlayOf<K extends Overlay["kind"]> = Extract<Overlay, { kind: K }>;

function TravelerList({ planner, overlay }: { planner: Planner; overlay: OverlayOf<"travelers"> }) {
  const {
    account,
    changeTraveler,
    goWith,
    cloudTrip,
    commitEdit,
    historyKey,
    open,
    setResult,
    store,
    trip,
    pending,
  } = planner;
  return (
    <Travelers
      key={historyKey + (overlay.first ?? "")}
      trip={trip}
      cloudTrip={cloudTrip}
      first={overlay.first}
      refresh={async () => store.apply(await store.reload({ only: [trip.id] }))}
      busy={pending}
      accountName={account.name}
      close={() => open(null)}
      change={changeTraveler}
      goWith={goWith}
      saveGuests={async (next) => {
        if (await commitEdit(next, trip)) {
          open(null);
          setResult("Travelers updated");
        }
      }}
    />
  );
}

function SeparatePlans({ planner, overlay }: { planner: Planner; overlay: OverlayOf<"split"> }) {
  const {
    busy,
    commitEdit,
    identity,
    jump,
    open,
    panels,
    planningFor,
    repeated,
    setResult,
    setTab,
    viewer,
    workingDay,
  } = planner;
  return (
    <SplitEditor
      onCancel={() => open(null)}
      trip={overlay.base}
      initial={overlay.base.splits.find((s) => s.id === overlay.splitId)}
      day={overlay.slot?.day ?? workingDay}
      startTime={overlay.slot?.time}
      busy={busy}
      viewer={!overlay.mode || overlay.mode === "new" ? planningFor : viewer}
      selfId={identity}
      fromVisit={overlay.fromVisit}
      mode={overlay.mode}
      onSave={async (changed, notice) => {
        const { next } = repeated({ base: overlay.base, next: changed });
        if (
          !(await commitEdit(next, overlay.base, {
            countShown: true,
            theirs: () => open(null),
          }))
        )
          return;
        panels.switchTo();
        open(null);
        setTab("agenda");
        const split = next.splits.find(
          (s) => s.id === overlay.splitId || !overlay.base.splits.some((old) => old.id === s.id),
        );
        if (
          split &&
          !overlay.base.splits.some(
            (s) => s.id === split.id && split.time.start.instant === s.time.start.instant,
          )
        )
          jump(clockFields(split.time).date, split.id);
        setResult(notice);
      }}
    />
  );
}

function Removal({ planner }: { planner: Planner }) {
  const { cloudTrip, open, panels, setActive, store, trip } = planner;
  return (
    <RemoveTrip
      cloudTrip={cloudTrip}
      close={() => open(null)}
      prepare={() => store.openAnother(trip.id)}
      removed={(next) => {
        store.wrote();
        panels.forget(trip.id);
        if (next) setActive(next, true);
        else eraseOffline();
        open(null);
        store.setTrips((trips) => trips.filter((c) => c.trip.id !== trip.id));
      }}
    />
  );
}

function TripSettings({ planner, base }: { planner: Planner; base: Trip }) {
  const { busy, cloudTrip, jump, open, settle, workingDay } = planner;
  return (
    <EditTrip
      initial={base}
      busy={busy}
      extra={
        <button
          type="button"
          className="danger footer-leading"
          disabled={busy}
          onClick={() => open({ kind: "remove" })}
        >
          {cloudTrip.role === "owner" ? "Delete trip" : "Leave trip"}
        </button>
      }
      onSave={async (next) => {
        if (!(await settle(next, base, { theirs: () => open(null) }))) return;
        if (workingDay < next.startDate || workingDay > next.endDate) jump(next.startDate);
        open(null);
      }}
    />
  );
}

function TripRow({
  title,
  about,
  busy,
  open,
  children,
}: {
  title: string;
  about: string;
  busy?: boolean;
  open: () => void;
  children?: ReactNode;
}) {
  return (
    <button className="trip-row" aria-busy={busy} onClick={open}>
      <span className="shelf-symbol">
        <Luggage size={16} />
      </span>
      <span>
        <strong>{title}</strong>
        <small>{about}</small>
      </span>
      {children}
    </button>
  );
}

function TripChoices({ planner }: { planner: Planner }) {
  const { cloud, busy, open, visitTrip, showClosed, store, trip } = planner;
  const opening = useTask();
  const [chosen, choose] = useState<string>();
  const left = useClosed();
  const show = (id: string) =>
    opening.run(async () => {
      choose(id);
      const found = await store.openTrip(id);
      if (left.current) return;
      visitTrip(id, found);
      open(null);
    });
  return (
    <div className="form">
      {cloud.map(({ trip: t }) => (
        <TripRow
          key={t.id}
          title={t.title}
          about={dateRange({ checkIn: t.startDate, checkOut: t.endDate }) + " · " + t.destination}
          busy={opening.busy && chosen === t.id}
          open={() => void show(t.id)}
        >
          {opening.busy && chosen === t.id ? (
            <LoaderCircle size={16} aria-hidden="true" />
          ) : (
            trip.id === t.id && <Check size={16} data-hint="Current trip" />
          )}
        </TripRow>
      ))}
      {store.closed.map((t) => (
        <TripRow
          key={t.id}
          title={t.title}
          about="Can’t be opened"
          open={() => {
            showClosed(t.id);
            open(null);
          }}
        />
      ))}
      {opening.error && (
        <p role="alert" className="error">
          {opening.error}
        </p>
      )}
      <button className="primary" disabled={busy} onClick={() => open({ kind: "new" })}>
        <Plus size={16} />
        Create trip
      </button>
    </div>
  );
}
