import {
  Float32,
  Float64,
  Int8,
  Int16,
  Int32,
  Int64,
  Int128,
  Name,
  UInt8,
  UInt16,
  UInt32,
  UInt64,
  UInt128,
  VarInt,
  VarUInt,
  type ABIEncoder,
  type ABISerializableConstructor,
} from "@wharfkit/antelope";

import { translate } from "../i18n";

export const validateName = (value: unknown): string => {
  if (typeof value !== "string" || !/^[.1-5a-z]{0,12}[.1-5a-j]?$/.test(value)) {
    throw new Error(translate("wallet.invalidName", { value }));
  }
  return value;
};

export class AbiName extends Name {
  static toABI(value: unknown, encoder: ABIEncoder) {
    Name.from(validateName(value)).toABI(encoder);
  }
}

const integerTypes = [
  Int8,
  Int16,
  Int32,
  Int64,
  Int128,
  UInt8,
  UInt16,
  UInt32,
  UInt64,
  UInt128,
  VarInt,
  VarUInt,
].map(
  (type) =>
    ({
      abiName: type.abiName,
      toABI(value: unknown, encoder: ABIEncoder) {
        if (
          (typeof value !== "number" && typeof value !== "string") ||
          (typeof value === "number" && !Number.isSafeInteger(value))
        ) {
          throw new Error(
            translate("wallet.integerExpected", { type: type.abiName }),
          );
        }
        const isVarInt = type === VarInt || type === VarUInt;
        const isWide = type.byteWidth >= 8 && !isVarInt;
        const integer = isWide
          ? String(value === "" ? 0 : value)
          : Number(value);
        if (
          typeof integer === "string"
            ? !/^-?\d+$/.test(integer)
            : !Number.isSafeInteger(integer)
        ) {
          throw new Error(
            translate("wallet.integerExpected", { type: type.abiName }),
          );
        }
        const checked =
          type === VarInt
            ? Int32.from(integer)
            : type === VarUInt
              ? UInt32.from(integer)
              : integer;
        type.from(checked).toABI(encoder);
      },
    }) as ABISerializableConstructor,
);

const floatTypes = [Float32, Float64].map(
  (type) =>
    ({
      abiName: type.abiName,
      toABI(value: unknown, encoder: ABIEncoder) {
        encoder.writeFloat(Number(value), type.byteWidth);
      },
    }) as ABISerializableConstructor,
);

export const abiEncodingTypes = [AbiName, ...integerTypes, ...floatTypes];
