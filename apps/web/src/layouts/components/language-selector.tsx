import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, Globe } from "lucide-react";

import {
  languages,
  preference,
  selectLanguage,
  useTranslation,
} from "../../app/i18n";

import "./language-selector.css";

const LanguageSelector = () => {
  const { t, i18n } = useTranslation();
  const available = Object.entries(languages);

  const options = [
    { value: "", label: t("common.automatic") },
    ...available.map(([value, { name }]) => ({ value, label: name })),
  ];
  const current = t("navigation.currentLanguage", {
    language: languages[i18n.language]?.name ?? i18n.language,
  });

  return (
    <Select.Root
      items={options}
      value={preference}
      modal={false}
      onValueChange={(value) => {
        if (value !== null) void selectLanguage(value);
      }}
    >
      <Select.Trigger
        className="language-trigger"
        aria-label={current}
        title={current}
      >
        <Globe size={18} aria-hidden="true" />
        <span>{i18n.language.toUpperCase()}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          align="end"
          sideOffset={8}
          alignItemWithTrigger={false}
          className="language-positioner"
        >
          <Select.Popup className="language-popup">
            <Select.List aria-label={t("common.language")}>
              {options.map(({ value, label }) => (
                <Select.Item
                  key={value}
                  value={value}
                  label={label}
                  className="language-option"
                >
                  <Select.ItemText lang={value || undefined}>
                    {label}
                  </Select.ItemText>
                  <Select.ItemIndicator>
                    <Check size={16} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
};

export default LanguageSelector;
