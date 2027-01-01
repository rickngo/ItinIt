import { joined, type Scope } from "@/lib/scope";
import { createPause } from "./timers";

const longestPause = 60_000;

type Source<Id extends string, Answer> = {
  load: (asked: Scope<Id>) => Promise<Answer>;
  writes: () => number;
  loaded: (answer: Answer, asked: Scope<Id>) => void;
  raced?: (answer: Answer) => void;
  failed?: (error: unknown) => void;
  gap?: number;
};

export function createLoading<Id extends string, Answer>(source: Source<Id, Answer>) {
  const { load, writes, loaded, raced, failed, gap = 0 } = source;
  let wanted: Scope<Id> | undefined;
  let loading = false;
  let saving = false;
  let lastLoad = -gap;
  const waiting = createPause();
  let wake: (() => void) | undefined;
  let visit = 0;

  const isSaving = () => saving;
  const want = (scope: Scope<Id>) => (wanted = joined(wanted, scope));

  const wait = (time: number) => new Promise<void>((resolve) => waiting.start(resolve, time));

  async function othersToo() {
    const early = lastLoad + gap - performance.now();
    if (early > 0) await wait(early);
  }

  async function pause(time: number) {
    const woken = new Promise<void>((resolve) => (wake = resolve));
    await Promise.race([woken, wait(time)]);
    waiting.stop();
    wake = undefined;
  }

  function take() {
    const asked = wanted;
    wanted = undefined;
    return asked;
  }

  async function loadWanted() {
    let time = 1000;
    while (wanted && !isSaving()) {
      await othersToo();
      const asked = isSaving() ? undefined : take();
      if (!asked) return;
      const [before, asker] = [writes(), visit];
      lastLoad = performance.now();
      const result = await load(asked).then(
        (answer) => ({ answer }),
        (error: unknown) => ({ error }),
      );
      if (asker !== visit) continue;
      if ("error" in result) {
        want(asked);
        failed?.(result.error);
        await pause(time);
        time = Math.min(time * 2, longestPause);
      } else if (isSaving() || writes() !== before) {
        raced?.(result.answer);
        want(asked);
      } else loaded(result.answer, asked);
    }
  }

  async function refresh(scope: Scope<Id> = "all") {
    want(scope);
    if (loading) return wake?.();
    if (saving) return;
    loading = true;
    try {
      await loadWanted();
    } finally {
      loading = false;
    }
  }

  return {
    want,
    refresh,
    isSaving,
    // Outside: A browser tells twice that somebody came back to the tab.
    returned: () => {
      if (!loading || wake) void refresh();
    },
    begin: () => {
      saving = true;
    },
    settle: () => {
      saving = false;
      if (wanted) void refresh(wanted);
    },
    stop: () => {
      visit++;
      wanted = undefined;
      wake?.();
    },
  };
}
