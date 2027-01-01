type Outcome<T> = {
  failed?: (e: unknown) => T | Promise<T>;
  done?: () => void;
};

// Outside: React Compiler leaves out components with `finally`, or a condition inside `try`.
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
