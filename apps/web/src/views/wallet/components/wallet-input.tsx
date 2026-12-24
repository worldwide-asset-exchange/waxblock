import type { ComponentProps } from "react";

type Props = ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
};

export default function WalletInput({ label, id, error, ...input }: Props) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input
        type="text"
        id={id}
        spellCheck={false}
        autoCapitalize="none"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id + "-error" : undefined}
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
