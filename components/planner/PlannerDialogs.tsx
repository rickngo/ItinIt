"use client";

import { Check, Luggage, Palette as PaletteIcon, Plus } from "lucide-react";
import { dateRange } from "@/lib/accommodation";
import { clockFields } from "@/lib/model";
import { eraseOffline } from "@/lib/offline";
import { deleteEntry } from "@/lib/planning";
import { AccountSettings } from "../trips/Account";
import { ColorEditor } from "../ui/CategoryColors";
import { Dialog } from "../ui/Dialog";
import { ItemForm } from "../visits/ItemForm";
import { TripForm } from "../trips/TripForm";
import { GroupEdits } from "../selection/GroupEdits";
import { RemoveTrip } from "../trips/RemoveTrip";
import { Sharing } from "../trips/Sharing";
import SplitEditor from "../travelers/SplitEditor";
import { Travelers } from "../travelers/Travelers";
import { message } from "../ui/message";
import { EditQuestionDialog } from "./EditQuestions";
import { CategoryKey } from "./Legend";
import type { Planner } from "./usePlanner";

/** The dialog that is open over the planner, and any question about an edit in front of it. */
export function PlannerDialogs({ planner }: { planner: Planner }) {
  const {
    account,
    answer,
    asking,
    baseColors,
    busy,
    changeTraveler,
    clash,
    cloud,
    cloudEntry,
    colors,
    commitEdit,
    disabled,
    editColors,
    editingColors,
    formQuestion,
    group,
    historyKey,
    identity,
    jump,
    open,
    overlay,
    panels,
    persist,
    personalColors,
    planningFor,
    renderInterest,
    saveColors,
    saveItem,
    setActive,
    setError,
    setResult,
    setTab,
    settle,
    store,
    switchProfile,
    trip,
    viewer,
    workingDay,
    writing,
  } = planner;
  return (
    <>
      {group.review && (
        <GroupEdits
          selection={group}
          busy={busy}
          onSave={async (next, base, label, reviewed) => {
            await persist(next, false, base, { label, reviewed });
            group.cancel();
            setResult(label + " · Saved");
          }}
        />
      )}
      {editingColors && (
        <ColorEditor
          trip={trip}
          colors={personalColors}
          baseColors={baseColors}
          onClose={() => editColors(false)}
          onSave={(next) => {
            saveColors(next);
          }}
        />
      )}
      {overlay?.kind === "item" && (
        <ItemForm
          initial={overlay.initial}
          trip={trip}
          isNew={overlay.fresh}
          busy={busy}
          workingDay={workingDay}
          onCancel={() => open(null)}
          renderInterest={renderInterest}
          onSave={saveItem}
          onDelete={async () => {
            if (
              await settle(deleteEntry(overlay.base, overlay.initial.id), overlay.base, {
                theirs: () => open(null),
              })
            )
              open(null);
          }}
        />
      )}
      {overlay?.kind === "travelers" && (
        <Travelers
          key={historyKey}
          trip={trip}
          entry={cloudEntry}
          joining={!!overlay.joining}
          helping={!!overlay.helping}
          refresh={async () => store.apply(await store.reload())}
          busy={writing}
          accountName={account.name}
          close={() => open(null)}
          change={changeTraveler}
          saveGuests={async (next) => {
            if (await commitEdit(next, trip)) {
              open(null);
              setResult("Travelers updated");
            }
          }}
        />
      )}
      {overlay?.kind === "split" && (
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
          onSwitch={switchProfile}
          mode={overlay.mode}
          onSave={async (next, notice) => {
            if (
              !(await commitEdit(next, overlay.base, {
                theirs: () => open(null),
              }))
            )
              return;
            if (overlay.fromVisit && panels.active) panels.discard(panels.active);
            else panels.switchTo();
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
      )}
      {overlay?.kind === "account" && (
        <AccountSettings
          account={account}
          close={() => open(null)}
          saved={(updated, conflict) => {
            store.setAccount(updated);
            store.setTrips((rows = []) =>
              rows.map((row) => ({
                ...row,
                labels: row.labels.map((l) =>
                  l.id === row.access.selfId
                    ? { ...l, name: updated.name, initial: Array.from(updated.last)[0]?.toUpperCase() ?? "" }
                    : l,
                ),
                members: row.members?.map((m) => (m.id === updated.id ? { ...m, name: updated.name } : m)),
              })),
            );
            if (!conflict) {
              open(null);
              setResult("Account name saved");
            }
          }}
        />
      )}
      {overlay?.kind === "remove" && (
        <RemoveTrip
          entry={cloudEntry}
          account={account}
          close={() => open(null)}
          removed={(id) => {
            const rest = cloud.filter((c) => c.trip.id !== id);
            store.wrote();
            panels.forget(id);
            if (rest[0]) setActive(rest[0].trip.id);
            open(null);
            store.setTrips(rest);
            if (!rest.length) eraseOffline();
          }}
        />
      )}
      {overlay &&
        overlay.kind !== "account" &&
        overlay.kind !== "remove" &&
        overlay.kind !== "item" &&
        overlay.kind !== "split" &&
        overlay.kind !== "travelers" && (
          <Dialog
            title={
              overlay.kind === "new"
                ? "Create a trip"
                : overlay.kind === "trip-settings"
                  ? "Edit trip"
                  : overlay.kind === "trips"
                    ? "My trips"
                    : overlay.kind === "share"
                      ? "Share trip"
                      : "Legend"
            }
            headerActions={
              overlay.kind === "legend" && (
                <button className="outline-new" onClick={() => editColors(true)}>
                  <PaletteIcon size={16} aria-hidden="true" /> Category colors
                </button>
              )
            }
            onClose={() => {
              if (!busy) open(null);
            }}
          >
            {overlay.kind === "legend" && (
              <div className="form">
                <CategoryKey trip={trip} colors={colors} />
              </div>
            )}
            {(overlay.kind === "new" || overlay.kind === "trip-settings") && (
              <TripForm
                initial={overlay.kind === "trip-settings" ? overlay.base : undefined}
                busy={busy}
                extra={
                  overlay.kind === "trip-settings" && (
                    <button
                      type="button"
                      className="danger footer-leading"
                      disabled={busy}
                      onClick={() => open({ kind: "remove" })}
                    >
                      {cloudEntry.role === "owner" ? "Delete trip" : "Leave trip"}
                    </button>
                  )
                }
                onSave={async (t) => {
                  if (overlay.kind === "trip-settings") {
                    if (!(await settle(t, overlay.base, { theirs: () => open(null) }))) return;
                    if (workingDay < t.startDate || workingDay > t.endDate) jump(t.startDate);
                  } else {
                    await persist(t, true);
                    setActive(t.id);
                  }
                  open(null);
                }}
              />
            )}
            {overlay.kind === "trips" && (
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
            )}
            {overlay.kind === "share" && (
              <Sharing
                key={trip.id}
                entry={cloudEntry}
                onRevoke={async () => store.apply(await store.reload())}
              />
            )}
          </Dialog>
        )}
      {clash && (
        <Dialog title="Someone else changed this too" onClose={() => clash.resolve()}>
          <div className="form">
            {clash.theirs.length > 0 && (
              <>
                <strong>Their version</strong>
                <ul>
                  {clash.theirs.map((row, i) => (
                    <li key={i}>{row}</li>
                  ))}
                </ul>
              </>
            )}
            <footer>
              <button type="button" onClick={() => clash.resolve("theirs")}>
                Use theirs
              </button>
              <button type="button" className="primary" onClick={() => clash.resolve("mine")}>
                Keep mine
              </button>
            </footer>
          </div>
        </Dialog>
      )}
      {asking && !formQuestion && (
        <EditQuestionDialog
          key={asking.question.kind}
          question={asking.question}
          answer={answer}
          onError={(e) => setError({ text: message(e) })}
        />
      )}
    </>
  );
}
