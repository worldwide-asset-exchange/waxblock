import {
  Authority,
  Name,
  PermissionLevel,
  PublicKey,
  Serializer,
} from "@wharfkit/antelope";

import { translate } from "../i18n";

export type EditableAuthority = {
  type: "key" | "account" | "wait";
  authority: string | number;
  weight: string | number;
};

export type BuiltAuthority = {
  threshold: number;
  keys: { key: string; weight: number }[];
  accounts: {
    permission: { actor: string; permission: string };
    weight: number;
  }[];
  waits: { wait_sec: number; weight: number }[];
};

export type ParsedAuthorization = {
  actor: string;
  permission: string;
};

const comparePublicKeys = (
  a: { key: string; weight: number },
  b: { key: string; weight: number },
) => {
  const left = PublicKey.from(a.key).toString();
  const right = PublicKey.from(b.key).toString();
  return left.localeCompare(right);
};

const comparePermissionLevels = (
  a: { permission: { actor: string; permission: string }; weight: number },
  b: { permission: { actor: string; permission: string }; weight: number },
) => {
  const left = `${a.permission.actor}@${a.permission.permission}`;
  const right = `${b.permission.actor}@${b.permission.permission}`;
  return left.localeCompare(right);
};

const toPositiveInteger = (value: string | number, label: string) => {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    throw new Error(translate("wallet.positiveInteger", { label }));
  }

  return numberValue;
};

const toCanonicalPermissionLevel = (value: string | number) => {
  const permission = PermissionLevel.from(String(value).trim());
  return {
    actor: permission.actor.toString(),
    permission: permission.permission.toString(),
  };
};

const assertValidName = (name: string, label: string) => {
  if (!Name.pattern.test(name) || name.length === 0 || name.length > 12) {
    throw new Error(translate("wallet.validAccount", { label }));
  }
};

const assertUnique = (seen: Set<string>, value: string, label: string) => {
  if (seen.has(value)) {
    throw new Error(translate("wallet.duplicate", { label, value }));
  }

  seen.add(value);
};

export const normalizePublicKey = (value: string | number) =>
  PublicKey.from(String(value).trim()).toString();

export const parseAuthorization = (value: string): ParsedAuthorization => {
  const trimmedValue = value.trim();
  const permission = toCanonicalPermissionLevel(trimmedValue);

  assertValidName(permission.actor, translate("wallet.authorizedActor"));
  assertValidName(
    permission.permission,
    translate("wallet.authorizedPermission"),
  );

  return permission;
};

export const buildSortedAuthority = (
  threshold: string | number,
  authorities: EditableAuthority[],
): BuiltAuthority => {
  const normalizedThreshold = toPositiveInteger(
    threshold,
    translate("wallet.threshold"),
  );
  const keys = [];
  const accounts = [];
  const waits = [];
  const seenKeys = new Set<string>();
  const seenAccounts = new Set<string>();
  const seenWaits = new Set<string>();
  let totalWeight = 0;

  authorities.forEach((authority, index) => {
    const rowLabel = translate("wallet.authorityRow", { number: index + 1 });
    const weight = toPositiveInteger(
      authority.weight,
      translate("wallet.weight", { row: rowLabel }),
    );
    totalWeight += weight;

    if (authority.type === "key") {
      const key = normalizePublicKey(authority.authority);
      assertUnique(seenKeys, key, translate("wallet.keyType"));
      keys.push({ key, weight });
      return;
    }

    if (authority.type === "account") {
      const permission = toCanonicalPermissionLevel(authority.authority);
      assertValidName(
        permission.actor,
        translate("wallet.actor", { row: rowLabel }),
      );
      assertValidName(
        permission.permission,
        translate("wallet.permission", { row: rowLabel }),
      );

      const permissionString = `${permission.actor}@${permission.permission}`;
      assertUnique(
        seenAccounts,
        permissionString,
        translate("wallet.accountPermission"),
      );
      accounts.push({ permission, weight });
      return;
    }

    if (authority.type === "wait") {
      const waitSec = toPositiveInteger(
        authority.authority,
        translate("wallet.waitSeconds", { row: rowLabel }),
      );
      const waitKey = String(waitSec);
      assertUnique(seenWaits, waitKey, translate("wallet.waitType"));
      waits.push({ wait_sec: waitSec, weight });
      return;
    }

    throw new Error(
      translate("wallet.hasAnUnsupportedAuthorityType", { row: rowLabel }),
    );
  });

  if (totalWeight < normalizedThreshold) {
    throw new Error(translate("wallet.insufficientWeight"));
  }

  const authority = Authority.from({
    threshold: normalizedThreshold,
    keys,
    accounts,
    waits,
  });
  authority.sort();

  const builtAuthority = Serializer.objectify(authority) as BuiltAuthority;

  builtAuthority.threshold = normalizedThreshold;
  builtAuthority.keys = builtAuthority.keys.sort(comparePublicKeys);
  builtAuthority.accounts = builtAuthority.accounts.sort(
    comparePermissionLevels,
  );
  builtAuthority.waits = builtAuthority.waits.sort(
    (a, b) => a.wait_sec - b.wait_sec,
  );

  return builtAuthority;
};
