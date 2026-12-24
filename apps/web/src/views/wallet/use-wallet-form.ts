import { useState, type FormEvent } from "react";

import config from "../../app/config";
import { normalizePublicKey } from "../../app/utilities/authority";

export function useWalletForm(
  errors: Record<string, string | undefined>,
  submit: () => void,
) {
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const first = Object.keys(errors).find((key) => errors[key]);
    if (first) {
      event.currentTarget
        .querySelector<HTMLElement>(`#wallet-${first}`)
        ?.focus();
      return;
    }
    submit();
  }

  function field(name: string) {
    return {
      id: `wallet-${name}`,
      error: submitted || touched[name] ? errors[name] : undefined,
      onBlur: () => setTouched((prev) => ({ ...prev, [name]: true })),
    };
  }

  return { field, onSubmit };
}

export function accountError(value: string) {
  if (!value) return "Enter an account name.";
  if (!/^[a-z1-5.]{0,11}[a-z1-5]$/.test(value))
    return "Use up to 12 characters (a–z, 1–5 or dots) and end with a letter or number.";
}

export function keyError(value: string) {
  try {
    normalizePublicKey(value);
  } catch {
    return "Enter a valid public key.";
  }
}

export function amountError(value: string, allowZero = false) {
  if (allowZero && value === "") return;
  if (!/^\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
    return "Enter a valid amount.";
  if (!allowZero && Number(value) === 0)
    return "Enter an amount greater than zero.";
  if ((value.split(".")[1]?.length ?? 0) > config.token_precision)
    return `Use no more than ${config.token_precision} decimal places.`;
}

export function resourceErrors(cpu: string, net: string) {
  return {
    cpu:
      amountError(cpu, true) ||
      (!Number(cpu) && !Number(net)
        ? "Enter a positive CPU or NET amount."
        : undefined),
    net: amountError(net, true),
  };
}

export function bytesError(value: string) {
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) <= 0
  )
    return "Enter a positive whole number of bytes.";
}
