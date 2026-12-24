import { format } from "date-fns";
import { afterEach, describe, expect, test } from "vitest";

import { formatTimestamp, localDateTimeToISO, unixSeconds } from "./date";

const originalTimezone = process.env.TZ;

afterEach(() => {
  if (originalTimezone === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = originalTimezone;
  }
});

describe("unixSeconds", () => {
  test.each(["Pacific/Auckland", "America/Los_Angeles"])(
    "treats timezone-less blockchain timestamps as UTC in %s",
    (timezone) => {
      process.env.TZ = timezone;

      expect(unixSeconds("2026-07-31T07:50:51.000")).toBe(
        Date.parse("2026-07-31T07:50:51.000Z") / 1000,
      );
    },
  );

  test("preserves an explicit timezone offset", () => {
    expect(unixSeconds("2026-07-31T07:50:51.000-04:00")).toBe(
      Date.parse("2026-07-31T07:50:51.000-04:00") / 1000,
    );
  });
});

describe("localDateTimeToISO", () => {
  test("converts local calendar fields to UTC", () => {
    expect(localDateTimeToISO("2026-07-31", "07:50")).toBe(
      new Date(2026, 6, 31, 7, 50).toISOString(),
    );
  });
});

test("formats the same chain timestamp in UTC and local time across a DST transition", () => {
  const timestamp = "2026-03-08T02:30:01.500";
  const pattern = "MMM dd yyyy, HH:mm:ss.SSS";

  expect(formatTimestamp(timestamp, pattern, true)).toBe(
    "Mar 08 2026, 02:30:01.500",
  );
  expect(formatTimestamp(timestamp, pattern)).toBe(
    format(new Date(`${timestamp}Z`), pattern),
  );
  expect(formatTimestamp("invalid", pattern)).toBe("");
});
