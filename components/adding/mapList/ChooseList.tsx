import { List } from "lucide-react";
import type { MapListImport } from "./mapListImport";

export function ChooseList({
  current: { lists, list },
  open,
}: {
  current: MapListImport;
  open: (list: number) => void;
}) {
  return (
    <>
      <p className="add-saved">Choose a list</p>
      <div className="add-choices">
        {lists.map(({ name, places }, at) => (
          <button
            key={at}
            type="button"
            className="add-choice"
            data-first={at === list || undefined}
            onClick={() => open(at)}
          >
            <List size={16} aria-hidden="true" />
            <span>{name}</span>
            <small>{places.length === 1 ? "1 place" : places.length + " places"}</small>
          </button>
        ))}
      </div>
    </>
  );
}
