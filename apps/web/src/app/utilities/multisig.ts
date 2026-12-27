import { ABICache } from "@wharfkit/abicache";
import {
  ABI,
  APIClient,
  Asset,
  Bytes,
  Checksum160,
  Checksum256,
  Checksum512,
  ExtendedAsset,
  Float32,
  Float64,
  Float128,
  Int64,
  Int128,
  Serializer,
  TimePoint,
  TimePointSec,
  Transaction,
  UInt8,
  UInt64,
  UInt128,
  type ABIDecoder,
  type ABIEncoder,
  type ABISerializableConstructor,
  type NameType,
  type TimePointType,
} from "@wharfkit/antelope";

import { translate } from "../i18n";
import type { ChainAction, WalletTransaction } from "../types/blockchain";
import { AbiName, abiEncodingTypes, validateName } from "./abi-encoding";
import { parseActionData, strictActionTypes } from "./contract-action";

type ProposalAction = Omit<WalletTransaction["actions"][number], "data"> & {
  data?: ChainAction["data"] | string;
};

class ProposalAsset extends Asset {
  static toABI(value: string, encoder: ABIEncoder) {
    const match =
      typeof value === "string" &&
      /^(-?\d+)(?:\.(\d*))?\s*([A-Z]{1,7})$/.exec(value.trim());
    if (!match) throw new Error(translate("wallet.invalidAssetString"));
    const [, whole, fraction, symbol] = match;
    Asset.from(`${whole}${fraction ? `.${fraction}` : ""} ${symbol}`).toABI(
      encoder,
    );
  }
}

class ProposalExtendedAsset extends ExtendedAsset {
  static toABI(
    value: { quantity: string; contract: string },
    encoder: ABIEncoder,
  ) {
    ProposalAsset.toABI(value.quantity, encoder);
    AbiName.toABI(value.contract, encoder);
  }
}

// Older proposal forms can supply numeric boolean values, including inside structs.
class ProposalBoolean extends UInt8 {
  static abiName = "bool";

  static toABI(value: boolean | number, encoder: ABIEncoder) {
    if (value === true || value === 1) {
      encoder.writeByte(1);
    } else if (value === false || value === 0) {
      encoder.writeByte(0);
    } else {
      throw new Error(translate("wallet.booleanExpected"));
    }
  }
}

// The explorer hashes and downloads the original uppercase ABI and WASM hex.
class ProposalBytes extends Bytes {
  toJSON() {
    return this.hexString.toUpperCase();
  }
}

class ProposalTimePoint extends TimePoint {
  static toABI(value: TimePointType, encoder: ABIEncoder) {
    if (typeof value === "string") {
      const milliseconds = Date.parse(`${value}Z`);
      if (!Number.isFinite(milliseconds))
        throw new Error(translate("wallet.invalidDateString"));
      Int64.from((BigInt(milliseconds) * 1000n).toString()).toABI(encoder);
    } else {
      TimePoint.from(value).toABI(encoder);
    }
  }
}

// Keep the existing raw proposal JSON while decoding fields with WharfKit.
const decodeAs = <T>(
  type: { abiName: string; fromABI: (decoder: ABIDecoder) => T },
  format: (value: T) => string | number,
) =>
  ({
    abiName: type.abiName,
    fromABI: (decoder: ABIDecoder) => format(type.fromABI(decoder)),
  }) as ABISerializableConstructor;

const proposalJsonTypes = [
  ProposalBytes,
  ...[Int64, UInt64, Int128, UInt128].map((type) => decodeAs(type, String)),
  ...[Float32, Float64].map((type) =>
    decodeAs<Float32 | Float64>(type, (value) => value.value),
  ),
  ...[Checksum160, Checksum256, Checksum512].map((type) =>
    decodeAs(type, (value) => String(value).toUpperCase()),
  ),
  decodeAs(Float128, (value) => value.data.hexString.toUpperCase()),
  decodeAs(TimePoint, (value) => {
    const microseconds = BigInt(value.value.toString());
    const milliseconds =
      (microseconds < 0 ? microseconds - 999n : microseconds) / 1000n;
    return new Date(Number(milliseconds)).toISOString().slice(0, -1);
  }),
  decodeAs(TimePointSec, (value) => value.toDate().toISOString().slice(0, -1)),
];

const proposalDecoders = (abi: ABI) => {
  const customTypes = [...proposalJsonTypes];
  let variantDepth = 0;
  for (const variant of abi.variants) {
    if (variant.types.length <= 128) continue;
    // WharfKit 4.0.2 reads a single byte for a variant's varuint index.
    customTypes.push({
      abiName: variant.name,
      fromABI(decoder: ABIDecoder) {
        const type = variant.types[decoder.readVaruint32()];
        if (!type)
          throw new Error(
            translate("wallet.invalidVariantIndexFor", { name: variant.name }),
          );
        if (variantDepth >= 32)
          throw new Error(translate("wallet.maximumDecodingDepthExceeded"));
        variantDepth++;
        try {
          return [
            type,
            Serializer.decode({ abi, type, data: decoder, customTypes }),
          ];
        } finally {
          variantDepth--;
        }
      },
    } as ABISerializableConstructor);
  }
  return customTypes;
};

const normalizeExtensionAliases = (abi: ABI) => {
  // WharfKit needs the extension marker on the field when checking for omitted bytes.
  if (!abi.types.some(({ type }) => type.endsWith("$"))) return abi;
  const aliases = new Map(
    abi.types.map(({ new_type_name, type }) => [new_type_name, type]),
  );
  return ABI.from({
    ...abi,
    structs: abi.structs.map((struct) => ({
      ...struct,
      fields: struct.fields.map((field) => {
        const visited = new Set<string>();
        let type = aliases.get(field.type);
        while (type && !visited.has(type)) {
          if (type.endsWith("$")) return { ...field, type };
          visited.add(type);
          type = aliases.get(type);
        }
        return field;
      }),
    })),
  });
};

const isOptionalType = (type: ABI.ResolvedType) => {
  const visited = new Set<ABI.ResolvedType>();
  for (
    let resolved = type;
    resolved && !visited.has(resolved);
    resolved = resolved.ref
  ) {
    if (resolved.isOptional) return true;
    if (resolved.isArray) return false;
    visited.add(resolved);
  }
  return false;
};

const encodeProposalData = (
  abi: ABI,
  type: string,
  data: ChainAction["data"],
  actionStruct: ProposalAction["actionStruct"],
) => {
  const customTypes = [
    ProposalBoolean,
    ProposalAsset,
    ProposalExtendedAsset,
    ProposalTimePoint,
    ...abiEncodingTypes,
    ...(actionStruct ? strictActionTypes : []),
  ];
  let firstOmittedExtension = Infinity;
  const hasExtensions = abi.structs.some(({ fields }) =>
    fields.some(({ type }) => type.endsWith("$")),
  );
  for (const { name } of hasExtensions ? abi.structs : []) {
    const fields = abi.resolveType(name).allFields;
    if (!fields?.some(({ type }) => type.isExtension)) continue;
    // Skip omitted trailing extensions before WharfKit validates their values.
    customTypes.push({
      abiName: name,
      toABI(value: Record<string, unknown>, encoder: ABIEncoder) {
        let skippedExtension = false;
        for (const field of fields) {
          const object = value[field.name];
          if (
            field.type.isExtension &&
            (object === undefined ||
              (object === null && !isOptionalType(field.type)))
          ) {
            firstOmittedExtension = Math.min(
              firstOmittedExtension,
              encoder.getData().length,
            );
            skippedExtension = true;
            continue;
          }
          if (skippedExtension) {
            throw new Error(
              translate("wallet.unexpectedFieldAfterAnOmittedExtension", {
                name: field.name,
              }),
            );
          }
          Serializer.encode({
            abi,
            type: field.type.typeName,
            object,
            encoder,
            customTypes,
          });
        }
      },
    } as ABISerializableConstructor);
  }
  const object = actionStruct
    ? parseActionData(actionStruct.fields, data)
    : data;
  const encoded = Serializer.encode({ abi, type, object, customTypes });
  if (encoded.length > firstOmittedExtension) {
    throw new Error(translate("wallet.extensionOrder"));
  }
  return encoded;
};

const getActionType = (abi: ABI, account: NameType, name: NameType) => {
  const type = abi.getActionType(name);
  if (!type)
    throw new Error(translate("wallet.unknownAction", { account, name }));
  return type;
};

const createAbiCache = (url: string) => new ABICache(new APIClient({ url }));

export const unpackProposal = (packedTransaction: string) =>
  Serializer.decode({
    type: Transaction,
    data: packedTransaction,
    customTypes: [ProposalBytes],
  });

export const decodeProposal = async (
  packedTransaction: string | Transaction,
  endpoint: string,
) => {
  const transaction =
    typeof packedTransaction === "string"
      ? unpackProposal(packedTransaction)
      : packedTransaction;
  const abis = createAbiCache(endpoint);
  const json = Serializer.objectify(transaction) as {
    actions: Required<ChainAction>[];
  };
  const actions = await Promise.all(
    transaction.actions.map(async (action, index) => {
      const abi = normalizeExtensionAliases(await abis.getAbi(action.account));
      return {
        ...json.actions[index],
        data: Serializer.objectify(
          Serializer.decode({
            abi,
            type: getActionType(abi, action.account, action.name),
            data: action.data,
            customTypes: proposalDecoders(abi),
          }),
        ) as Record<string, unknown>,
      };
    }),
  );
  return {
    ...json,
    expiration: transaction.expiration.toDate().toISOString().slice(0, -1),
    transaction_extensions: transaction.transaction_extensions.flatMap(
      ({ type, data }) => [type.toNumber(), data.hexString.toUpperCase()],
    ),
    actions,
  };
};

export const serializeProposalActions = (
  actions: ProposalAction[],
  endpoint: string,
) => {
  const abis = createAbiCache(endpoint);
  return Promise.all(
    actions.map(
      async ({ account, name, authorization, data, actionStruct }) => {
        validateName(account);
        validateName(name);
        authorization?.forEach(({ actor, permission }) => {
          validateName(actor);
          validateName(permission);
        });
        if (typeof data === "string") {
          Bytes.from(data);
          return { account, name, authorization, data };
        }
        const abi = normalizeExtensionAliases(await abis.getAbi(account));
        const encoded = encodeProposalData(
          abi,
          getActionType(abi, account, name),
          data,
          actionStruct,
        );
        return {
          account,
          name,
          authorization,
          data: encoded.hexString.toUpperCase(),
        };
      },
    ),
  );
};
