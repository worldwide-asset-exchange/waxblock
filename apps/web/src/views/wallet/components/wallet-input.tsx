import type { ComponentProps } from "react";

import HelpButton from "../../../app/components/ui/HelpButton";

type Props = ComponentProps<"input"> & {
  id: string;
  label: string;
  help?: string;
  error?: string;
};

export default function WalletInput({
  label,
  id,
  help,
  error,
  ...input
}: Props) {
  const fieldLabel = <label htmlFor={id}>{label}</label>;
  const descriptions = [error && id + "-error", help && id + "-help"]
    .filter(Boolean)
    .join(" ");
  return (
    <>
      {help ? (
        <div className="field_help">
          {fieldLabel}
          <HelpButton
            label={label + " help"}
            descriptionId={id + "-help"}
            description={help}
          />
        </div>
      ) : (
        fieldLabel
      )}
      <input
        type="text"
        id={id}
        spellCheck={false}
        autoCapitalize="none"
        aria-invalid={Boolean(error)}
        aria-describedby={descriptions || undefined}
        {...input}
      />
      {error && (
        <p id={id + "-error"} className="wallet-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
