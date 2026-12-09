import { ABICache } from "@wharfkit/abicache";
import {
  ABI,
  APIClient,
  Bytes,
  Checksum160,
  Checksum256,
  Checksum512,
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
} from "@wharfkit/antelope";
import type { ChainAction } from "../types/blockchain";

// Older proposal forms can supply numeric boolean values, including inside structs.
class ProposalBoolean extends UInt8 {
  static abiName = "bool";

  static toABI(value: boolean | number, encoder: ABIEncoder) {
    if (value === true || value === 1) {
      encoder.writeByte(1);
    } else if (value === false || value === 0) {
      encoder.writeByte(0);
    } else {
      throw new Error("Expected a boolean or 0 or 1.");
    }
  }
}

// The explorer hashes and downloads the original uppercase ABI and WASM hex.
class ProposalBytes extends Bytes {
  toJSON() {
    return this.hexString.toUpperCase();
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
  decodeAs(TimePoint, (value) =>
    new Date(Number(value.value) / 1000).toISOString().slice(0, -1),
  ),
  decodeAs(TimePointSec, (value) => value.toDate().toISOString().slice(0, -1)),
];

const getActionType = (abi: ABI, account: NameType, name: NameType) => {
  const type = abi.getActionType(name);
  if (!type) throw new Error(`Unknown action ${account}::${name}.`);
  return type;
};

const createAbiCache = (url: string) => new ABICache(new APIClient({ url }));

export const decodeProposal = async (
  packedTransaction: string,
  endpoint: string,
) => {
  const transaction = Serializer.decode({
    type: Transaction,
    data: packedTransaction,
    customTypes: [ProposalBytes],
  });
  const abis = createAbiCache(endpoint);
  const json = Serializer.objectify(transaction) as {
    actions: Required<ChainAction>[];
  };
  const actions = await Promise.all(
    transaction.actions.map(async (action, index) => {
      const abi = await abis.getAbi(action.account);
      return {
        ...json.actions[index],
        data: Serializer.objectify(
          Serializer.decode({
            abi,
            type: getActionType(abi, action.account, action.name),
            data: action.data,
            customTypes: proposalJsonTypes,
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
  actions: ChainAction[],
  endpoint: string,
) => {
  const abis = createAbiCache(endpoint);
  return Promise.all(
    actions.map(async ({ account, name, authorization, data }) => {
      const abi = await abis.getAbi(account);
      const encoded = Serializer.encode({
        abi,
        type: getActionType(abi, account, name),
        object: data,
        customTypes: [ProposalBoolean],
      });
      return {
        account,
        name,
        authorization,
        data: encoded.hexString.toUpperCase(),
      };
    }),
  );
};
