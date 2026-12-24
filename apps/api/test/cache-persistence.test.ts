import type { LocalStorage } from "node-persist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startCachePersistence } from "../src/cachePersistence.js";
import { state } from "../src/state.js";

describe("API cache persistence", () => {
  const tenMinutes = 10 * 60 * 1000;
  const result = { file: "cacheData", content: null };
  const setItem = vi.fn<LocalStorage["setItem"]>();
  let persistence: ReturnType<typeof startCachePersistence>;

  beforeEach(() => {
    vi.useFakeTimers();
    setItem.mockReset().mockResolvedValue(result);
    persistence = startCachePersistence({ setItem });
  });

  afterEach(() => {
    void persistence.stop();
    vi.useRealTimers();
  });

  it("writes the snapshot only after each ten-minute interval", async () => {
    await vi.advanceTimersByTimeAsync(tenMinutes - 1);
    expect(setItem).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(setItem).toHaveBeenCalledExactlyOnceWith(
      "cacheData",
      state.cacheData,
    );

    await vi.advanceTimersByTimeAsync(tenMinutes);
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it("skips overlapping writes and allows a final flush after stopping", async () => {
    setItem.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(() => resolve(result), 2 * tenMinutes),
        ),
    );

    await vi.advanceTimersByTimeAsync(2 * tenMinutes);
    expect(setItem).toHaveBeenCalledTimes(1);

    const pending = persistence.stop();
    expect(pending).toBe(persistence.flush());
    await vi.advanceTimersByTimeAsync(tenMinutes);
    await pending;

    await persistence.flush();
    await vi.advanceTimersByTimeAsync(tenMinutes);
    expect(setItem).toHaveBeenCalledTimes(2);
  });

  it("retries at the next interval after a storage failure", async () => {
    setItem.mockRejectedValueOnce(new Error("cache unavailable"));

    await vi.advanceTimersByTimeAsync(tenMinutes);
    expect(setItem).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(tenMinutes);
    expect(setItem).toHaveBeenCalledTimes(2);
  });
});
