"use client";

import { clockFields } from "@/lib/model";
import { eraseOffline } from "@/lib/offline";
import { Profile } from "../trips/Profile";
import { ColorEditor } from "../ui/CategoryColors";
import { GroupEdits } from "../selection/GroupEdits";
import { RemoveTrip } from "../trips/RemoveTrip";
import SplitEditor from "../travelers/SplitEditor";
import { Travelers } from "../travelers/Travelers";
import { message } from "../ui/message";
import { ClashDialog } from "./ClashDialog";
import { EditQuestionDialog } from "./EditQuestions";
import { TripDialog } from "./TripDialog";
import type { Planner } from "./usePlanner";

export function PlannerDialogs({ planner }: { planner: Planner }) {
  const {
    account,
    answer,
    appearance,
    asking,
    baseColors,
    busy,
    changeTraveler,
    clash,
    cloud,
    cloudEntry,
    commitEdit,
    editColors,
    editingColors,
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
    saveColors,
    setActive,
    setError,
    setResult,
    setTab,
    skipParentWarning,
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
          colors={personalColors}
          baseColors={baseColors}
          onClose={() => editColors(false)}
          onSave={(next) => {
            saveColors(next);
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
      )}
      {overlay?.kind === "account" && (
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
      )}
      {overlay?.kind === "remove" && (
        <RemoveTrip
          entry={cloudEntry}
          close={() => open(null)}
          removed={(id) => {
            const rest = cloud.filter((c) => c.trip.id !== id);
            store.wrote();
            panels.forget(id);
            if (rest[0]) setActive(rest[0].trip.id, true);
            open(null);
            store.setTrips(rest);
            if (!rest.length) eraseOffline();
          }}
        />
      )}
      {overlay && <TripDialog planner={planner} overlay={overlay} />}
      {clash && <ClashDialog {...clash} />}
      {asking && (
        <EditQuestionDialog
          key={asking.question.kind}
          question={asking.question}
          answer={answer}
          skipWarning={skipParentWarning}
          onError={(e) => setError({ text: message(e) })}
        />
      )}
    </>
  );
}
