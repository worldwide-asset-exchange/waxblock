# Translating WaxBlock

English is the source language and fallback. The web app loads English at startup so a missing message or failed language download can fall back immediately. Once two or more languages are registered, a globe button in the header opens the language selector. Wide screens also show the active language code.

## Adding a language

1. Copy [the English catalog](../apps/web/src/app/i18n/locales/en) to a sibling directory named for the BCP 47 tag, such as `de`.
2. Translate each feature JSON file. Keep the keys, interpolation variables such as `{{amount}}`, and named React components such as `<payer/>`. Reorder them as needed. For plural messages, provide the suffixes required by `Intl.PluralRules` for that language.
3. In the new directory's `index.ts`, export the matching date-fns locale as `dateLocale`. For German, use `export { de as dateLocale } from "date-fns/locale/de"`.
4. Add the language to [the registry](../apps/web/src/app/i18n/index.ts) using its native name and a dynamic import. Vite will load that catalog and its date locale only when selected.

```ts
de: { name: "Deutsch", load: () => import("./locales/de") },
```

5. Run `npm test` and `npm run build` from the repository root. The catalog tests check registered languages against English for feature coverage, plural forms, placeholders, and empty values. TypeScript checks translation keys against the English catalog.
6. Check navigation, long labels, dates, account history, and wallet confirmation on desktop and mobile. Check direction and layout separately for right-to-left languages.

## Runtime behavior

A successful manual choice is saved in `waxblock.language`. A failed download keeps the current language and saved preference so the user can retry. Automatic mode clears that preference and checks the browser's language list in order. It prefers an exact match, then a matching script or base language. Register a base tag such as `pt` for a translation intended for all regions.

Automatic mode preserves browser number formatting. Compact suffixes, dates and document direction follow the active language. WharfKit keeps its own browser detection while WaxBlock offers only English. Once more languages are registered, its dialogs follow the active language and fall back to English for unsupported languages.

## Adding messages

Use `useTranslation()` in components and `translate()` in ordinary functions. Import both from the web app's `app/i18n` module. Resolve labels during rendering so a language change updates the UI. Use `Trans` for sentences containing links or emphasis. Keep a complete sentence together whenever possible.

Use the display helpers in `app/utilities/format.ts` and `app/utilities/date.ts`. Keep `tokenInputFormat` for canonical amounts. Account names, token symbols, contract and action identifiers, raw provider responses, and signed transaction data must retain their original values.
