"use client";

import { Check, Luggage, Palette as PaletteIcon, Plus } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import type { Trip } from "@/lib/model";
import { Sharing } from "../trips/Sharing";
import { TripForm } from "../trips/TripForm";
import { Dialog } from "../ui/Dialog";
import { CategoryKey } from "./Legend";
import type { Overlay } from "./overlay";
import type { Planner } from "./usePlanner";

export function TripDialog({ planner, overlay }: { planner: Planner; overlay: Overlay }) {
  const { account, busy, cloudEntry, colors, editColors, open, persist, setActive, store, trip } = planner;
  const close = () => {
    if (!busy) open(null);
  };
  switch (overlay.kind) {
    case "new":
      return (
        <Dialog title="Create a trip" onClose={close}>
          <TripForm
            account={account}
            busy={busy}
            onSave={async (created) => {
              await persist(created, true);
              setActive(created.id);
              open(null);
            }}
          />
        </Dialog>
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
            entry={cloudEntry}
            onRevoke={async () => store.apply(await store.reload())}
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
    default:
      return null;
  }
}

function TripSettings({ planner, base }: { planner: Planner; base: Trip }) {
  const { account, busy, cloudEntry, jump, open, settle, workingDay } = planner;
  return (
    <TripForm
      account={account}
      initial={base}
      busy={busy}
      extra={
        <button
          type="button"
          className="danger footer-leading"
          disabled={busy}
          onClick={() => open({ kind: "remove" })}
        >
          {cloudEntry.role === "owner" ? "Delete trip" : "Leave trip"}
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

function TripChoices({ planner }: { planner: Planner }) {
  const { cloud, disabled, open, setActive, trip } = planner;
  return (
    <div className="form">
      {cloud.map(({ trip: t }) => (
        <button
          key={t.id}
          className="trip-row"
          onClick={() => {
            setActive(t.id);
            open(null);
          }}
        >
          <span className="shelf-symbol">
            <Luggage size={16} />
          </span>
          <span>
            <strong>{t.title}</strong>
            <small>
              {dateRange({ checkIn: t.startDate, checkOut: t.endDate })} · {t.destination}
            </small>
          </span>
          {trip.id === t.id && <Check size={16} data-hint="Current trip" />}
        </button>
      ))}
      <button className="primary" disabled={disabled} onClick={() => open({ kind: "new" })}>
        <Plus size={16} />
        Create trip
      </button>
    </div>
  );
}
