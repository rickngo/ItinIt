type Outcome<T> = {
  failed?: (e: unknown) => T | Promise<T>;
  done?: () => void;
};

/**
 * For components and hooks. React Compiler leaves them out when they have `finally`, or a condition inside `try`.
 * Without `failed`, the caller gets the error.
 */
export async function attempt<T>(task: () => Promise<T>, { failed, done }: Outcome<T>): Promise<T> {
  try {
    return await task();
  } catch (e) {
    if (!failed) throw e;
    return await failed(e);
  } finally {
    done?.();
  }
}
