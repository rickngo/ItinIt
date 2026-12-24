"use client";

import { reusableActivities } from "@/lib/model";
import { ActivityFieldSet } from "../library/ActivityFields";
import { PanelHeader } from "../library/ActivityPanel";
import { DeleteDialogAction, Dialog } from "../ui/Dialog";
import { RemoveDialog } from "../ui/RemoveDialog";
import { message } from "../ui/message";
import { AttendanceFields, BookingFields, IdentityFields } from "./ItemFields";
import { ItemFormFooter } from "./ItemFormFooter";
import { ItemTimeFields } from "./ItemTimeFields";
import Options, { OptionReview } from "./Options";
import { type ItemFormProps, useItemForm } from "./useItemForm";

export function ItemForm(props: ItemFormProps) {
  const form = useItemForm(props);
  const {
    addAlternatives,
    applyOptionDecision,
    askRemove,
    audience,
    block,
    busy,
    canAddAlternatives,
    change,
    choice,
    chooseOption,
    confirmDelete,
    dirty,
    draftActivity,
    draftFields,
    inPlan,
    initial,
    isNew,
    item,
    onCancel,
    onDelete,
    optionDecision,
    panel,
    removeOption,
    renderInterest,
    savedActivity,
    setConfirmDelete,
    setError,
    setItem,
    setOptionDecision,
    submit,
    timed,
    trip,
    visibleBlocks,
  } = form;
  const deleteLabel = initial.date ? "Remove from itinerary" : "Delete from library";
  const dialogTitle = !isNew
    ? "Edit item"
    : initial.date
      ? "Add to itinerary"
      : initial.category === "hotel"
        ? "Save a hotel"
        : "Save an activity";
  const editor = (
    <form className="form" onSubmit={submit} noValidate aria-busy={busy} inert={!!panel?.review}>
      <div className="panel-inputs">
        <IdentityFields form={form} />
        <ItemTimeFields form={form} />
        <AttendanceFields form={form} />
        {!block && inPlan && (!timed || !item.pathId) && visibleBlocks.length > 0 && (
          <label>
            Outing
            <select
              value={item.blockId ?? ""}
              onChange={(event) => change("blockId", event.target.value || null)}
            >
              <option value="">None</option>
              {visibleBlocks.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {!block && !choice && !savedActivity && (
          <ActivityFieldSet trip={trip} activity={draftActivity} edits={draftFields} />
        )}
        {choice && (
          <Options
            item={item}
            activities={trip.activities}
            onChange={setItem}
            renderInterest={renderInterest}
            onChoose={chooseOption}
            onRemove={removeOption}
          />
        )}
        {canAddAlternatives && item.activityId && (
          <div>
            <button type="button" className="outline-new" onClick={addAlternatives}>
              Add options
            </button>
          </div>
        )}
        <BookingFields form={form} />
      </div>
      <ItemFormFooter form={form} />
      {optionDecision && (
        <Dialog
          title={optionDecision.kind === "choose" ? "Review backups" : "Remove option"}
          onClose={() => setOptionDecision(null)}
        >
          <OptionReview
            decision={optionDecision}
            item={item}
            onCancel={() => setOptionDecision(null)}
            onConfirm={(removeIds) =>
              applyOptionDecision(
                removeIds,
                optionDecision.kind === "choose" ? optionDecision.chosenId : (item.primaryOptionId ?? null),
                optionDecision.kind === "choose",
              )
            }
          />
        </Dialog>
      )}
    </form>
  );

  const placed =
    !isNew &&
    savedActivity &&
    !reusableActivities(trip).some((activity) => activity.id === initial.activityId)
      ? { name: initial.title, address: initial.location || initial.region }
      : undefined;
  const close = () => {
    if (!busy) onCancel();
  };

  // The panel leaves the screen while this saves, so its question goes first.
  async function removeFromPanel() {
    setConfirmDelete(false);
    try {
      await onDelete();
    } catch (failure) {
      setError(message(failure, "Couldn’t remove this. Try again."));
    }
  }

  const content = (
    <>
      {editor}
      {confirmDelete && (
        <RemoveDialog
          verb={initial.date ? "Remove" : "Delete"}
          name={initial.title}
          busy={busy}
          close={() => setConfirmDelete(false)}
          remove={panel ? removeFromPanel : onDelete}
        >
          {initial.unusualAttendance && <p>Removes the linked visit for {audience}.</p>}
          {initial.booked && <p>Your booking won’t be canceled.</p>}
        </RemoveDialog>
      )}
    </>
  );
  if (panel)
    return (
      <>
        <PanelHeader
          title={!isNew ? "Edit visit" : savedActivity ? "New visit" : "Add to itinerary"}
          close={panel.close}
          dirty={dirty}
          remove={isNew ? undefined : askRemove}
          place={placed}
          disabled={busy}
        />
        {content}
        {panel.review}
      </>
    );
  const headerActions = !isNew && (
    <DeleteDialogAction label={deleteLabel} disabled={busy || Boolean(optionDecision)} onClick={askRemove} />
  );
  return (
    <Dialog title={dialogTitle} onClose={close} headerActions={headerActions}>
      {content}
    </Dialog>
  );
}
