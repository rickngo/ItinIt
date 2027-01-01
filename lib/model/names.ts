export const nameKey = (name = "") => name.trim().toLowerCase();
export const sameName = (a?: string, b?: string) => nameKey(a) === nameKey(b);
