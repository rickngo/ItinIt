export function sure<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null)
    throw Error("Something is missing here. Reload the page and try again.");
  return value;
}

export const firstOf = <T>(rows: ArrayLike<T>) => sure(rows[0]);
export const lastOf = <T>(rows: ArrayLike<T>) => sure(rows[rows.length - 1]);
