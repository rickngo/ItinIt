import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { usePhotos } from "@/components/trips/usePhotos";
import { loadPhotos, type Photos } from "@/lib/cloud";
import { idFor } from "../ids";

vi.mock(import("@/lib/cloud"), async (original) => ({ ...(await original()), loadPhotos: vi.fn() }));

test("photos that arrive after the page has closed are ignored", async () => {
  const { promise, resolve } = Promise.withResolvers<Photos>();
  vi.mocked(loadPhotos).mockReturnValue(promise);
  const { result, unmount } = renderHook(() => usePhotos(idFor("owner"), undefined, 0));
  let late!: Promise<void>;
  act(() => void (late = result.current.load()));
  unmount();
  vi.stubGlobal("window", undefined);
  resolve({ photos: {}, travelers: {}, versions: {} });
  await expect(late).resolves.toBeUndefined();
});
