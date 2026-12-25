import { Dialog } from "../../ui/windows/Dialog";
import type { TripSaves } from "../saving/useTripSaves";

export function ClashDialog({ theirs, resolve }: NonNullable<TripSaves["clash"]>) {
  return (
    <Dialog title="Someone else changed this too" onClose={() => resolve()}>
      <div className="form">
        {theirs.length > 0 && (
          <>
            <strong>Their version</strong>
            <ul>
              {theirs.map((row, i) => (
                <li key={i}>{row}</li>
              ))}
            </ul>
          </>
        )}
        <footer>
          <button type="button" onClick={() => resolve("theirs")}>
            Use theirs
          </button>
          <button type="button" className="primary" onClick={() => resolve("mine")}>
            Keep mine
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
