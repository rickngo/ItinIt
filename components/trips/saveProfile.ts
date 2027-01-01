import { type Account, saveAccountName } from "@/lib/cloud";
import type { TripsStore } from "./useTrips";

export type Names = Pick<Account, "first" | "last" | "preferred">;

export const namesOf = ({ first, last, preferred }: Account): Names => ({ first, last, preferred });
export const sameNames = (a: Names, b: Names) =>
  a.first.trim() === b.first.trim() &&
  a.last.trim() === b.last.trim() &&
  a.preferred.trim() === b.preferred.trim();

function showName({ setAccount, setTrips }: TripsStore, account: Account) {
  const { id, last, name } = account;
  setAccount(account);
  setTrips((rows) =>
    rows.map((row) => ({
      ...row,
      labels: row.labels.map((l) =>
        l.id === row.access.selfId ? { ...l, name, initial: Array.from(last)[0]?.toUpperCase() ?? "" } : l,
      ),
      members: row.members?.map((m) => (m.id === id ? { ...m, name } : m)),
    })),
  );
}

export async function saveNames(account: Account, { first, last, preferred }: Names, store: TripsStore) {
  const { updated, conflict } = await saveAccountName(account, first, last, preferred);
  showName(store, updated);
  if (!conflict) return;
  const name = [updated.first, updated.last].filter(Boolean).join(" ");
  const shown = updated.preferred ? " (shown as " + updated.preferred + ")" : "";
  throw Error("Another session saved " + name + shown + ". Cancel to keep that name or save your changes.");
}
