// Outside: A connection can stay open without ever answering.
export const limitedFetch =
  (limit: number): typeof fetch =>
  (input, init) => {
    const late = AbortSignal.timeout(limit);
    return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, late]) : late });
  };
