/** What to load: everything, or only what has these IDs. */
export type Scope = "all" | ReadonlySet<string>;

export const only = (id: string): Scope => new Set([id]);

export function joined(a: Scope | undefined, b: Scope): Scope {
  return a === "all" || b === "all" ? "all" : new Set([...(a ?? []), ...b]);
}

export const idsOf = (scope: Scope) => (scope === "all" ? undefined : [...scope]);
