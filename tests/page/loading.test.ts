import { afterEach, expect, test, vi } from "vitest";
import { createLoading } from "../../components/ui/loading";
import { only } from "../../lib/scope";

afterEach(() => vi.useRealTimers());

function start(answers: ("fail" | "ok")[]) {
  vi.useFakeTimers();
  const asked: unknown[] = [];
  const loaded: unknown[] = [];
  const failed = vi.fn();
  const loading = createLoading<string, string>({
    load: async (scope) => {
      asked.push(scope);
      if (answers.shift() === "fail") throw Error("Down");
      return "answer";
    },
    writes: () => 0,
    loaded: (_, scope) => loaded.push(scope),
    failed,
  });
  return { loading, asked, loaded, failed };
}

test("a server that stays away is asked again for as long as it takes, at most once a minute", async () => {
  const { loading, asked, loaded, failed } = start(Array(12).fill("fail"));
  void loading.refresh(only("a"));
  await vi.advanceTimersByTimeAsync(63_000);
  expect(asked).toHaveLength(7);
  await vi.advanceTimersByTimeAsync(6 * 60_000);
  expect(failed).toHaveBeenCalledTimes(12);
  expect(loaded).toEqual([new Set(["a"])]);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(asked).toHaveLength(13);
});

test("coming back asks at once, for everything that is still missing", async () => {
  const { loading, asked, loaded } = start(["fail"]);
  void loading.refresh(only("a"));
  await vi.advanceTimersByTimeAsync(10);
  loading.returned();
  await vi.advanceTimersByTimeAsync(10);
  expect(asked).toHaveLength(2);
  expect(loaded).toEqual(["all"]);
});

test("nothing loads during a save, and what was asked for meanwhile loads after it", async () => {
  const { loading, asked, loaded } = start([]);
  loading.begin();
  void loading.refresh(only("a"));
  void loading.refresh(only("b"));
  await vi.advanceTimersByTimeAsync(5000);
  expect(asked).toEqual([]);
  loading.settle();
  await vi.advanceTimersByTimeAsync(10);
  expect(loaded).toEqual([new Set(["a", "b"])]);
});
