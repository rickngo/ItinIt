import { useState } from "react";

const same = <T extends object>(a: T, b: T) => {
  const keys = Object.keys(a) as (keyof T)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
};

function keeper<T extends object>(first: T) {
  let kept = first;
  return (value: T) => {
    if (!same(kept, value)) kept = value;
    return kept;
  };
}

/** Keeps handing out one object until something in it changes, so that what draws from it isn’t drawn again. */
export function useSame<T extends object>(value: T): T {
  const [keep] = useState(() => keeper(value));
  return keep(value);
}
