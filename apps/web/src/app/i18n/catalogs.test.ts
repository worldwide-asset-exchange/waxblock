import { expect, test } from "vitest";

import { languages } from "./index";
import { messages as english } from "./locales/en";

const placeholders = (text: string) =>
  (text.match(/{{[^}]+}}|<\/?[\w]+\s*\/?>/g) ?? []).sort();

test.each(Object.keys(languages))(
  "%s includes every feature, message and placeholder",
  async (code) => {
    const { messages, dateLocale } = await languages[code].load();
    expect(dateLocale.code.split("-")[0]).toBe(code.split("-")[0]);
    expect(Object.keys(messages).sort()).toEqual(Object.keys(english).sort());
    const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
    for (const [feature, strings] of Object.entries(english)) {
      const translated = messages[feature];
      const expected: Record<string, string> = {};
      for (const [key, text] of Object.entries(strings)) {
        if (key.endsWith("_one")) continue;
        if (key.endsWith("_other")) {
          const stem = key.slice(0, -6);
          for (const form of forms) expected[stem + "_" + form] = text;
        } else expected[key] = text;
      }
      expect(Object.keys(translated).sort(), feature).toEqual(
        Object.keys(expected).sort(),
      );
      for (const [key, source] of Object.entries(expected)) {
        const message = translated[key];
        expect(message.trim(), feature + "." + key).not.toBe("");
        expect(placeholders(message), feature + "." + key).toEqual(
          placeholders(source),
        );
      }
    }
  },
);
