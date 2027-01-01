import { dayOfSpan } from "../agendaLayout";
import type { AgendaState } from "../useAgenda";
import type { AgendaPlan } from "../useAgendaPlan";

export function DropLine({
  agenda,
  layout: { day, windows },
}: {
  agenda: AgendaState;
  layout: AgendaPlan["dayAgenda"][number];
}) {
  const { dayStart, dropTarget, feedback, hourHeight, list, preview, proposal, timed } = agenda;
  const resizing =
    preview &&
    (timed.some((span) => span.item.id === preview.id && dayOfSpan(span) === day) ||
      windows.some(
        (span) =>
          (preview.start === undefined ? span.last : span.first) && span.separatePlans.id === preview.id,
      ));
  const proposed = resizing
    ? (preview.start ?? preview.end)
    : dropTarget?.day === day
      ? dropTarget.minute
      : undefined;
  if (proposed === undefined || !feedback) return null;
  return (
    <div
      className="ag-proposal"
      ref={proposal}
      data-conflict={feedback.conflict}
      style={list ? undefined : { top: ((proposed - dayStart) / 60) * hourHeight }}
    >
      <div className="ag-drop-line" />
      <div className="ag-feedback" role="status">
        <b>{feedback.range}</b> {feedback.booked && "Booked · "}
        {feedback.status}
      </div>
    </div>
  );
}
