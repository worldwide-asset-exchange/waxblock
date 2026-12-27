// @vitest-environment happy-dom
import { de } from "date-fns/locale/de";
import { afterEach, expect, test, vi } from "vitest";

import { amount, percent, usd } from "../../views/tokens/market";
import { formatTimestamp } from "../utilities/date";
import { tokenFormat, tokenInputFormat } from "../utilities/format";
import {
  detectLanguage,
  initializeLanguage,
  languages,
  numberFormatter,
  selectLanguage,
  translate,
} from "./index";

const registered = { ...languages };
afterEach(async () => {
  vi.unstubAllGlobals();
  delete languages.de;
  Object.assign(languages, registered);
  localStorage.clear();
  await selectLanguage("");
});

test.each([
  [["es-MX", "de-AT"], "de"],
  [["zh-TW"], "zh-Hant"],
  [["zh-Hans-CN"], "zh-Hans"],
  [["invalid_tag", "fr"], "en"],
  [["en-GB", "de"], "en"],
] as const)("matches browser preferences %j", (tags, expected) => {
  expect(detectLanguage(tags, ["en", "de", "zh-Hans", "zh-Hant"])).toBe(
    expected,
  );
});

test("loads only the selected language and preserves canonical amounts", async () => {
  const load = vi.fn(async () => ({
    dateLocale: de,
    messages: { common: { language: "Sprache" } },
  }));
  languages.de = { name: "Deutsch", load };
  const format = numberFormatter({ minimumFractionDigits: 2 });
  expect(load).not.toHaveBeenCalled();
  await selectLanguage("de");
  expect(load).toHaveBeenCalledTimes(1);
  expect(translate("common.language")).toBe("Sprache");
  expect(translate("common.automatic")).toBe("Use browser language");
  expect(document.documentElement.lang).toBe("de");
  expect(formatTimestamp("2026-03-08T02:30:01Z", "MMMM", true)).toBe("März");
  expect(tokenFormat("1234.5678", 4)).toBe("1.234,5678");
  expect(tokenInputFormat("1234.5678", 4)).toBe("1234.5678");
  expect(format.format(1234)).toBe("1.234,00");
  expect(usd(1234)).toBe("1.234,00\u00a0$");
  expect(usd(0.000000013)).toBe("0,000000013\u00a0$");
  expect(percent(8.16)).toBe("8,16\u00a0%");
  expect(percent(0.0003, true)).toBe("+0,0003\u00a0%");
  expect(percent(0, true)).toBe("0,00\u00a0%");
  expect(amount("1000000000.00000001", "WAX")).toBe(
    "1.000.000.000,00000001 WAX",
  );
  expect(localStorage.getItem("waxblock.language")).toBe("de");
  await selectLanguage("en");
  expect(format.format(1234)).toBe("1,234.00");
  expect(translate("common.language")).toBe("Language");
});

test("prefers a saved selection and recovers from a failed language download", async () => {
  const load = vi.fn(async () => ({
    dateLocale: de,
    messages: { common: { language: "Sprache" } },
  }));
  languages.de = { name: "Deutsch", load };
  await selectLanguage("en");
  localStorage.setItem("waxblock.language", "de");
  load.mockRejectedValueOnce(new Error("offline"));
  await initializeLanguage();
  expect(document.documentElement.lang).toBe("en");
  expect(translate("common.language")).toBe("Language");
  await initializeLanguage();
  expect(translate("common.language")).toBe("Sprache");
  await selectLanguage("");
  expect(localStorage.getItem("waxblock.language")).toBeNull();
});
