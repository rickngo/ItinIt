"use client";

import { type ReactNode, useState } from "react";
import { Check, LoaderCircle, Luggage, Palette as PaletteIcon, Plus } from "lucide-react";
import { dateRange } from "@/lib/stays";
import {
  type TripId,
  clockFields,
  type Trip,
  duringTrip,
  calendarDays,
  dayAt,
  travelClock,
} from "@/lib/model";
import { eraseOffline } from "@/lib/offline";
import SeparatePlansEditor from "../../travelers/SeparatePlansEditor";
import { Travelers } from "../../travelers/Travelers";
import { EditTrip } from "../../trips/EditTrip";
import { NewTrip } from "../../trips/NewTrip";
import { Profile } from "../../trips/Profile";
import { RemoveTrip } from "../../trips/RemoveTrip";
import { Sharing } from "../../trips/Sharing";
import { SendFeedback } from "../../feedback/SendFeedback";
import { Dialog } from "../../ui/windows/Dialog";
import { CategoryKey } from "../header/Legend";
import { useClosed } from "../../ui/hooks/useClosed";
import { useTask } from "../../ui/hooks/useTask";
import type { Overlay } from "./overlay";
import type { Planner } from "../usePlanner";

export function OverlayDialog({
  app,
  view,
  page,
  panels,
  dialogs,
  saves,
  saving,
  travelers,
  notices,
  overlay,
}: Pick<
  Planner,
  "app" | "view" | "page" | "panels" | "dialogs" | "saves" | "saving" | "travelers" | "notices"
> & {
  overlay: Overlay;
}) {
  const { account, appearance, store } = app;
  const { colors, trip } = view;
  const { setActive } = page;
  const { editColors, feedback, open } = dialogs;
  const { create } = saves;
  const { busy } = saving;
  const { setResult } = notices;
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
            setActive((await create(created)).id);
            open(null);
          }}
        />
      );
    case "trip-settings":
      return (
        <Dialog title="Edit trip" onClose={close}>
          <TripSettings
            view={view}
            page={page}
            dialogs={dialogs}
            saves={saves}
            saving={saving}
            base={overlay.base}
          />
        </Dialog>
      );
    case "trips":
      return (
        <Dialog title="My trips" onClose={close}>
          <TripChoices app={app} view={view} page={page} dialogs={dialogs} saving={saving} />
        </Dialog>
      );
    case "share":
      return <ShareTrip app={app} view={view} close={close} />;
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
    case "feedback":
      return (
        <SendFeedback
          drafts={feedback}
          trip={trip.id}
          section={page.tab}
          close={close}
          done={() => {
            open(null);
            setResult("Feedback sent. Thank you!");
          }}
        />
      );
    case "remove":
      return <Removal app={app} view={view} page={page} panels={panels} dialogs={dialogs} />;
    case "separatePlans":
      return (
        <SeparatePlans
          view={view}
          page={page}
          panels={panels}
          dialogs={dialogs}
          saves={saves}
          saving={saving}
          notices={notices}
          overlay={overlay}
        />
      );
    case "travelers":
      return (
        <TravelerList
          app={app}
          view={view}
          dialogs={dialogs}
          saves={saves}
          saving={saving}
          travelers={travelers}
          notices={notices}
          overlay={overlay}
        />
      );
  }
}

function ShareTrip({ app, view, close }: Pick<Planner, "app" | "view"> & { close: () => void }) {
  return (
    <Dialog title="Share trip" onClose={close}>
      <Sharing
        key={view.trip.id}
        cloudTrip={view.cloudTrip}
        onRevoke={async () => app.store.apply(await app.store.reload({ only: [view.trip.id] }))}
      />
    </Dialog>
  );
}

type OverlayOf<K extends Overlay["kind"]> = Extract<Overlay, { kind: K }>;

function TravelerList({
  app,
  view,
  dialogs,
  saves,
  saving,
  travelers,
  notices,
  overlay,
}: Pick<Planner, "app" | "view" | "dialogs" | "saves" | "saving" | "travelers" | "notices"> & {
  overlay: OverlayOf<"travelers">;
}) {
  const { account, store } = app;
  const { cloudTrip, historyKey, trip } = view;
  const { open } = dialogs;
  const { commitEdit } = saves;
  const { pending } = saving;
  const { changeTraveler, goWith } = travelers;
  const { setResult } = notices;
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

function SeparatePlans({
  view,
  page,
  panels,
  dialogs,
  saves,
  saving,
  notices,
  overlay,
}: Pick<Planner, "view" | "page" | "panels" | "dialogs" | "saves" | "saving" | "notices"> & {
  overlay: OverlayOf<"separatePlans">;
}) {
  const { identity, viewer } = view;
  const { jump, setTab, workingDay } = page;
  const { open } = dialogs;
  const { commitEdit, repeated } = saves;
  const { busy } = saving;
  const { setResult } = notices;
  return (
    <SeparatePlansEditor
      onCancel={() => open(null)}
      trip={overlay.base}
      initial={overlay.base.separatePlans.find((s) => s.id === overlay.separatePlansId)}
      day={overlay.slot?.day ?? workingDay}
      startTime={overlay.slot?.time}
      busy={busy}
      viewer={viewer}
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
        const separatePlans = next.separatePlans.find(
          (s) =>
            s.id === overlay.separatePlansId || !overlay.base.separatePlans.some((old) => old.id === s.id),
        );
        if (
          separatePlans &&
          !overlay.base.separatePlans.some(
            (s) => s.id === separatePlans.id && separatePlans.time.start.instant === s.time.start.instant,
          )
        ) {
          const { date } = clockFields(separatePlans.time);
          const dates = calendarDays(travelClock(next), next);
          jump(dayAt(dates, date, separatePlans.time.start.instant).day, separatePlans.id);
        }
        setResult(notice);
      }}
    />
  );
}

function Removal({
  app,
  view,
  page,
  panels,
  dialogs,
}: Pick<Planner, "app" | "view" | "page" | "panels" | "dialogs">) {
  const { store } = app;
  const { cloudTrip, trip } = view;
  const { setActive } = page;
  const { open } = dialogs;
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

function TripSettings({
  view,
  page,
  dialogs,
  saves,
  saving,
  base,
}: Pick<Planner, "view" | "page" | "dialogs" | "saves" | "saving"> & { base: Trip }) {
  const { cloudTrip } = view;
  const { jump, workingDay } = page;
  const { open } = dialogs;
  const { settle } = saves;
  const { busy } = saving;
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
        if (!duringTrip(next, workingDay)) jump(next.startDate);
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

function TripChoices({
  app,
  view,
  page,
  dialogs,
  saving,
}: Pick<Planner, "app" | "view" | "page" | "dialogs" | "saving">) {
  const { cloud, store } = app;
  const { trip } = view;
  const { visitTrip } = page;
  const { open, showClosed } = dialogs;
  const { busy } = saving;
  const opening = useTask();
  const [chosen, choose] = useState<TripId>();
  const left = useClosed();
  const show = (id: TripId) =>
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
