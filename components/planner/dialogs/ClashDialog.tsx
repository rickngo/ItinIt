import { Dialog } from "../../ui/windows/Dialog";
import type { Saving } from "../saving/useSaving";

export function ClashDialog({ theirs, resolve }: NonNullable<Saving["saving"]["clash"]>) {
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
          <button className="outline-new" type="button" onClick={() => resolve("theirs")}>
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
