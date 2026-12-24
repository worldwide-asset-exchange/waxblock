import { expect, test } from "vitest";

import { formatUtcSecond } from "../src/utils/date.js";

test("block timestamps and cron lookups use the same UTC second", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    const key = "2026-03-08T02:30:00";
    expect(formatUtcSecond("2026-03-08T02:30:00.500")).toBe(key);
    expect(formatUtcSecond("2026-03-07T21:30:00.500-05:00")).toBe(key);
    expect(formatUtcSecond(new Date("2026-03-08T02:30:00.000Z"))).toBe(key);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});
