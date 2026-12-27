import { useState, type FormEvent } from "react";

import config from "../../app/config";
import { translate } from "../../app/i18n";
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
  if (!value) return translate("wallet.enterAnAccountName");
  if (!/^[a-z1-5.]{0,11}[a-z1-5]$/.test(value))
    return translate("wallet.accountRules");
}

export function keyError(value: string) {
  try {
    normalizePublicKey(value);
  } catch {
    return translate("wallet.enterAValidPublicKey");
  }
}

export function amountError(value: string, allowZero = false) {
  if (allowZero && value === "") return;
  if (!/^\d+(\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
    return translate("wallet.enterAValidAmount");
  if (!allowZero && Number(value) === 0)
    return translate("wallet.enterAnAmountGreaterThanZero");
  if ((value.split(".")[1]?.length ?? 0) > config.token_precision)
    return translate("wallet.decimalLimit", {
      count: Number(config.token_precision),
    });
}

export function resourceErrors(cpu: string, net: string) {
  return {
    cpu:
      amountError(cpu, true) ||
      (!Number(cpu) && !Number(net)
        ? translate("wallet.enterAPositiveCpuOrNetAmount")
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
    return translate("wallet.enterAPositiveWholeNumberOfBytes");
}
