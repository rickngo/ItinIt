// Outside: TypeScript gives the keys of an object back as any text.
export const keysOf = <T extends object>(labels: T) => Object.keys(labels) as Extract<keyof T, string>[];
