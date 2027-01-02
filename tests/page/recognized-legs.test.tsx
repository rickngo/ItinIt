import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useLegDraft } from "../../components/transport/useLegDraft";
import { blankLeg, train } from "../../components/transport/transportDraft";
import { sampleTrip } from "../../lib/sampleTrip";

test("only what somebody types counts as a change, not what the app recognizes", () => {
  const leg = { ...blankLeg(train, sampleTrip.startDate, sampleTrip.timeZone), from: "YVR", to: "HND" };
  const window = renderHook(() =>
    useLegDraft({
      trip: sampleTrip,
      legs: [leg],
      placed: true,
      save: () => {},
      saveMode: () => Promise.resolve(sampleTrip),
      close: () => {},
    }),
  ).result;
  act(() => window.current.recognize((now) => ({ ...now, to: "Haneda" })));
  expect(window.current).toMatchObject({ leg: { to: "Haneda" }, dirty: false });
  act(() => window.current.change((now) => ({ ...now, to: "Narita" })));
  expect(window.current.dirty).toBe(true);
});
