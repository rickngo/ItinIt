export function SamePlaceToStay({
  separate,
  change,
}: {
  separate: boolean;
  change: (separate: boolean) => void;
}) {
  return (
    <div className="toggle" role="group" aria-label="Same place to stay">
      <button type="button" aria-pressed={!separate} onClick={() => change(false)}>
        Extend stay
      </button>
      <button type="button" aria-pressed={separate} onClick={() => change(true)}>
        Separate stay
      </button>
    </div>
  );
}
