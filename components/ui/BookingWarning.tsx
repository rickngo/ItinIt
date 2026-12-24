/** Says that taking a confirmation off the plan cancels nothing. */
export function BookingWarning({ reference }: { reference?: string }) {
  return (
    <small className="booking-warning">
      Removes the confirmation{reference ? " " + reference : ""} from this trip only.
    </small>
  );
}
