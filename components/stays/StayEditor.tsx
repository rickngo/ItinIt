"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { dateRange, stayWord } from "@/lib/accommodation";
import { deleteEntry } from "@/lib/planning";
import { PanelHeader } from "../library/ActivityPanel";
import { RemoveDialog } from "../ui/RemoveDialog";
import { ArrivalFields, CompareFields, NightFields, StayDetails } from "./StayFields";
import { StayImpact } from "./StayImpact";
import { Comparison, OptionFields } from "./StayOptions";
import { type StayFormProps, useStayForm } from "./useStayForm";

export default function StayEditor(props: StayFormProps) {
  const form = useStayForm(props);
  const {
    active,
    adding,
    busy,
    cancel,
    choose,
    chosen,
    close,
    comparison,
    dates,
    deleting,
    dirty,
    editor,
    error,
    formElement,
    hotels,
    index,
    info,
    multi,
    options,
    original,
    override,
    save,
    select,
    setDeleting,
    setError,
    setOverride,
    submit,
    trip,
    update,
    validDates,
    visible,
    wide,
  } = form;
  const compare = multi && !override && (
    <Comparison
      trip={trip}
      options={options}
      dates={dates}
      active={index}
      chosen={chosen}
      select={(i) => {
        select(i);
        formElement.current?.querySelector<HTMLInputElement>("[name=price]")?.focus();
      }}
      choose={(id) => {
        choose(id);
        dirty();
      }}
    />
  );
  const portal = visible && comparison && wide;
  // The comparison is above the hotel list. Reveal it once on opening, without
  // moving focus out of the editor or scrolling again on every price edit.
  useEffect(() => {
    if (!portal || !multi || override) return;
    const frame = requestAnimationFrame(() => comparison?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [portal, multi, override, comparison]);
  return (
    <>
      <PanelHeader
        title={override ? "Edit night" : original ? "Edit stay" : "Add stay"}
        close={close}
        dirty={editor.dirty}
        remove={original && (() => setDeleting(true))}
        place={trip.activities.find((hotel) => hotel.id === original?.activityId)}
        disabled={busy}
      />
      <form
        className="form stay-form"
        ref={formElement}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onChange={() => {
          dirty();
          setError("");
        }}
      >
        <div className="panel-inputs stay-inputs">
          {!original && (
            <div>
              <button
                type="button"
                className="activity-link"
                onClick={() => {
                  setOverride(!override);
                  setError("");
                }}
              >
                {override
                  ? "Add a stay instead"
                  : info.status === "Needs accommodation" && !info.override
                    ? "No stay needed?"
                    : stayWord(info.status) + " · Change"}
              </button>
            </div>
          )}
          {override ? (
            <NightFields form={form} />
          ) : (
            <>
              <StayDetails form={form} />
              {portal ? createPortal(compare, comparison) : compare}
              {multi && (
                <label>
                  Edit hotel option
                  <select value={index} onChange={(e) => select(Number(e.target.value))}>
                    {options.map((o, i) => (
                      <option key={o.activityId} value={i}>
                        {o.property.name}
                        {chosen === o.activityId ? " · Chosen" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <OptionFields
                active={active}
                original={original}
                multi={multi}
                dates={dates}
                validDates={validDates}
                update={update}
              />
              <CompareFields form={form} />
              <ArrivalFields form={form} />
            </>
          )}
        </div>
        <footer>
          {!override && <StayImpact form={form} />}
          {error && (
            <span role="alert" className="error">
              {error}
            </span>
          )}
          <button
            type="button"
            className="outline-new"
            disabled={busy}
            onClick={cancel}
            data-hint={editor.dirty ? "Discard unsaved changes" : undefined}
          >
            Cancel
          </button>
          <button className="primary" disabled={busy || (!override && adding)}>
            {override ? "Save changes" : original ? "Save changes" : "Add stay"}
          </button>
        </footer>
      </form>
      {deleting && original && (
        <RemoveDialog
          name={
            original.comparing ? "stay" : (hotels.find((a) => a.id === original.activityId)?.name ?? "stay")
          }
          busy={busy}
          close={() => setDeleting(false)}
          remove={async () => {
            // The panel leaves the screen while this saves, so its question goes first.
            setDeleting(false);
            await save(deleteEntry(trip, original.id), original.checkIn).catch((e) => setError(e.message));
          }}
        >
          <p>{dateRange(original)}</p>
          {original.bookings.map((b) => (
            <strong key={b.activityId}>
              {hotels.find((a) => a.id === b.activityId)?.name} · {b.reference} · Your booking won’t be
              canceled.
            </strong>
          ))}
        </RemoveDialog>
      )}
    </>
  );
}
