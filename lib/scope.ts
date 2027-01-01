/** What to load: everything, or only what has these IDs. */
export type Scope<Id extends string> = "all" | ReadonlySet<Id>;

export const only = <Id extends string>(id: Id): Scope<Id> => new Set([id]);

export function joined<Id extends string>(a: Scope<Id> | undefined, b: Scope<Id>): Scope<Id> {
  return a === "all" || b === "all" ? "all" : new Set([...(a ?? []), ...b]);
}

export const idsOf = <Id extends string>(scope: Scope<Id>) => (scope === "all" ? undefined : [...scope]);
