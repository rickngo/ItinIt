"use client";

import {
  formatDate,
  type ItemDraft,
  journeysFor,
  libraryItem,
  newId,
  reusableActivities,
  timeOverlaps,
  transportLeg,
  travelerNames,
} from "@/lib/model";
import { deleteEntry, saveMode } from "@/lib/planning";
import { PanelHeader } from "../library/ActivityPanel";
import ActivityPicker from "../library/ActivityPicker";
import { ItemForm } from "../visits/ItemForm";
import JourneyEditor from "../transport/JourneyEditor";
import StayEditor from "../stays/StayEditor";
import { DraftNotice } from "./DraftNotice";
import { BookingQuestion } from "./EditQuestions";
import { PausedDrafts } from "./PausedDrafts";
import { focusSave } from "./pageFocus";
import type { Planner } from "./usePlanner";
import type { VisitEditor } from "./useVisitPanels";

type PanelProps = {
  planner: Planner;
  editor: VisitEditor;
  /** Puts the panel away, and keeps a draft. */
  close: () => void;
  /** Drops the panel with its changes. */
  cancel: () => void;
};

function JourneyPanel({ planner, editor, close, cancel }: PanelProps) {
  const {
    account,
    commitEdit,
    disabled,
    identity,
    jump,
    labels,
    panelFocus,
    panels,
    persist,
    sentForm,
    setResult,
    tab,
    travelerId,
  } = planner;
  const { initial, base } = editor;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={editor.fresh ? "Add transport" : "Edit transport"}
      className="activity-panel journey-panel"
      hidden={editor !== panels.active}
    >
      <JourneyEditor
        editor={editor}
        homeAirport={account.settings.homeAirport}
        visible={editor === panels.active}
        busy={disabled || !!editor.saving}
        cancel={cancel}
        close={close}
        dirty={(journeyError) => {
          if (!editor.dirty || editor.journeyError !== journeyError) panels.update(editor, { journeyError });
        }}
        saveMode={async (mode, remove) => {
          const changed = remove ? deleteEntry(base, mode.id) : saveMode(base, mode);
          const saved = await persist(changed, false, base);
          panels.update(editor, {
            base: {
              ...base,
              activities: [
                ...base.activities.filter((a) => a.id !== mode.id),
                ...saved.activities.filter((a) => a.id === mode.id),
              ],
            },
          });
        }}
        save={async (next, day, id) => {
          try {
            const journey = next.journeys.find(
              (j) => j.id === initial.id || !base.journeys.some((b) => b.id === j.id),
            );
            const reveal = () => {
              if (tab === "transport") panelFocus.focusNext({ journeyId: journey?.id });
              if (tab !== "agenda") return;
              const visible = journey && journeysFor(next, travelerId).find((j) => j.id === journey.id);
              const timed = visible?.legs.find((l) => !l.pending);
              jump(timed ? transportLeg(next, timed).date : day, timed?.id ?? id);
            };
            if (
              await commitEdit(next, base, {
                reviewedJourney: true,
                editor,
                shown: reveal,
                theirs: () => panels.discard(editor),
              })
            ) {
              sentForm(editor);
              const first = journey && transportLeg(next, journey.legs[0]!);
              const last = journey && transportLeg(next, journey.legs.at(-1)!);
              const route =
                first?.route && last?.route ? first.route.from + " → " + last.route.to : first?.label;
              const who =
                journey?.legs.length === 1 &&
                first?.travelerIds &&
                travelerNames(next, first.travelerIds, identity, labels);
              setResult(
                [first ? "Saved " + route : "Transport removed", formatDate(day), who]
                  .filter(Boolean)
                  .join(" · "),
              );
            }
          } catch (e) {
            panels.update(editor, { failed: true });
            throw e;
          }
        }}
      />
    </section>
  );
}

function StayPanel({ planner, editor, close, cancel }: PanelProps) {
  const { commitEdit, comparison, disabled, jump, panels, sentForm, setResult, travelerId, trip } = planner;
  const { base } = editor;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={editor.fresh ? "Add stay" : "Edit stay"}
      className="activity-panel stay-panel"
      hidden={editor !== panels.active}
    >
      <StayEditor
        editor={editor}
        visible={editor === panels.active}
        comparison={comparison}
        cancel={cancel}
        close={close}
        busy={disabled || !!editor.saving}
        dirty={() => {
          if (!editor.dirty) panels.update(editor, {});
        }}
        save={async (next, day) => {
          try {
            if (
              await commitEdit(next, base, {
                editor,
                shown: () => jump(day),
                theirs: () => panels.discard(editor),
              })
            ) {
              sentForm(editor);
              setResult("Stay saved · " + formatDate(day));
            }
          } catch (e) {
            panels.update(editor, { failed: true });
            throw e;
          }
        }}
        schedule={(day, time, kind, hotel) => {
          const routine = reusableActivities(trip).find((a) => a.id === "reusable-activity-" + kind)!;
          panels.visit({
            kind: "item",
            fresh: true,
            base: trip,
            travelerId,
            initial: {
              ...libraryItem(trip, routine),
              id: newId(),
              date: day,
              time,
              notes: hotel,
            },
          });
        }}
      />
    </section>
  );
}

function VisitPanel({ planner, editor, close, cancel }: PanelProps) {
  const {
    actions,
    answer,
    busy,
    disabled,
    edits,
    formQuestion,
    openJourney,
    openStay,
    panelFocus,
    panels,
    renderInterest,
    saveItem,
    sentForm,
    settle,
    show,
    travelerId,
    trip,
    workingDay,
  } = planner;
  const { initial, base } = editor;
  const activity = initial.activityId ? edits.find(initial.activityId) : undefined;
  const title =
    editor.kind === "picker"
      ? "Add to " +
        formatDate(initial.date!, {
          weekday: "long",
          month: "short",
          day: "numeric",
        })
      : editor.fresh
        ? "Add to itinerary"
        : "Edit visit";
  const save = async (draft: ItemDraft) => {
    try {
      await saveItem(draft, editor);
    } catch (e) {
      panelFocus.focusNext("retry");
      panels.update(editor, { failed: true });
      throw e;
    }
  };
  // The form shows its own booking question.
  const question = formQuestion?.editorId === initial.id ? formQuestion.question : undefined;
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={title}
      hidden={editor !== panels.active}
      className="activity-panel visit-panel"
      onChangeCapture={() => {
        if (!editor.dirty) panels.update(editor, {});
      }}
      onClickCapture={(e) => {
        if (
          !editor.dirty &&
          (e.target as Element).closest(
            ".toggle button, .activity-suggestions button, .extra button, .form > div > .outline-new",
          )
        )
          panels.update(editor, {});
      }}
    >
      {editor.kind === "picker" ? (
        <>
          <PanelHeader title={title} close={close} dirty={editor.dirty} disabled={busy} />
          <ActivityPicker
            trip={base}
            initial={initial}
            busy={disabled || !!editor.saving}
            onCancel={cancel}
            onSave={save}
            onDetails={(item) => panels.update(editor, { kind: "item", initial: item })}
          />
        </>
      ) : (
        <ItemForm
          initial={initial}
          trip={base}
          isNew={editor.fresh}
          travelerId={editor.travelerId ?? travelerId}
          onTransport={(day, time, started) => {
            if (!started) panels.discard(editor);
            openJourney(undefined, day, time);
          }}
          onStay={(day, name) => {
            panels.discard(editor);
            openStay(day, undefined, undefined, undefined, name);
          }}
          onSeparate={(mode) => {
            const visit = base.visits.find((v) => v.id === initial.id);
            const split = visit && base.splits.find((s) => timeOverlaps(s.time, visit.time));
            show({ kind: "split", base, fromVisit: initial.id, mode, splitId: split?.id });
          }}
          dirty={editor.dirty}
          panel={{
            close,
            title: activity?.name,
            review: question && (
              <BookingQuestion
                question={question}
                answer={(reply) => {
                  if (reply === "cancel") requestAnimationFrame(focusSave);
                  answer(reply);
                }}
              />
            ),
            details:
              activity && trip.activities.some((a) => a.id === activity.id)
                ? () => actions.details(activity.id)
                : undefined,
          }}
          busy={disabled || !!editor.saving}
          workingDay={workingDay}
          onCancel={cancel}
          renderInterest={renderInterest}
          onSave={save}
          onDelete={async () => {
            if (
              await settle(deleteEntry(base, initial.id), base, {
                editor,
                shown: () => panelFocus.leave(editor, activity?.id),
                theirs: () => panels.discard(editor),
              })
            )
              sentForm(editor);
          }}
        />
      )}
    </section>
  );
}

/** The open form beside the section, and the unsaved ones that wait out of sight. */
export function EditorPanels({ planner }: { planner: Planner }) {
  const { edits, panelFocus, panels, setResumeId } = planner;
  return panels.sessions.map((editor) => {
    const { initial, base } = editor;
    const cancel = () => {
      panels.discard(editor);
      panelFocus.leave(editor, initial.activityId && edits.find(initial.activityId)?.id);
    };
    const close = () => {
      if (!editor.dirty) return cancel();
      panels.switchTo();
      setResumeId(initial.id);
      panelFocus.focusNext("resume");
    };
    const Panel =
      initial.category === "transport" ? JourneyPanel : initial.category === "hotel" ? StayPanel : VisitPanel;
    return (
      <PausedDrafts.Provider
        key={base.id + "/" + initial.id + "/" + editor.serial}
        value={editor === panels.active ? <DraftNotice planner={planner} /> : null}
      >
        <Panel planner={planner} editor={editor} close={close} cancel={cancel} />
      </PausedDrafts.Provider>
    );
  });
}
