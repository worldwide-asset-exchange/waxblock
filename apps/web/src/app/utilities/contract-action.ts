import {
  ABI,
  Float32,
  Float64,
  Serializer,
  UInt8,
  type ABIEncoder,
  type ABISerializableConstructor,
} from "@wharfkit/antelope";

import { translate } from "../i18n";
import { abiEncodingTypes } from "./abi-encoding";

export type ContractField = ABI.Field & {
  fields?: ContractField[];
  item?: ContractField;
  size?: number;
  baseType: string;
  kind: "json" | "bool" | "text";
  variant: boolean;
  optional: boolean;
  extension: boolean;
  allowEmpty: boolean;
};

function resolve(type: ABI.ResolvedType) {
  const seen = new Set<ABI.ResolvedType>();
  let optional = false;
  let extension = false;
  while (type) {
    if (seen.has(type)) throw new Error("Circular ABI alias");
    seen.add(type);
    extension ||= type.isExtension;
    optional ||= type.isOptional || extension;
    if (type.isArray || !type.ref) return { type, optional, extension };
    type = type.ref;
  }
}

export function actionFields(
  source: ABI | Partial<ABI.Def>,
  action: string,
): ContractField[] | null {
  try {
    const abi = ABI.from(source);
    const name = abi.getActionType(action);
    if (!name) return null;
    const root = resolve(abi.resolveType(name));
    const fields = root.type.allFields;
    if (
      !fields ||
      root.type.isArray ||
      new Set(fields.map((f) => f.name)).size !== fields.length
    )
      return null;
    // Bound recursive structs and leave unusual shapes editable as JSON.
    let remaining = 500;
    function describe(
      name: string,
      source: ABI.ResolvedType,
      depth = 0,
    ): ContractField {
      const { type, optional, extension } = resolve(source);
      if (!name || !type.name) throw new Error("Invalid ABI field");
      const structured =
        type.isArray ||
        type.fields ||
        type.variant ||
        type.name === "extended_asset";
      const field: ContractField = {
        name,
        type: source.typeName,
        baseType: type.name,
        variant: !type.isArray && Boolean(type.variant),
        optional,
        extension,
        kind: structured ? "json" : type.name === "bool" ? "bool" : "text",
        allowEmpty:
          !structured && ["name", "string", "bytes"].includes(type.name),
      };
      if (depth < 5 && --remaining > 0) {
        if (type.isArray) {
          field.item = describe("item", abi.resolveType(type.name), depth + 1);
          field.size = type.size;
        } else if (type.allFields) {
          field.fields = type.allFields.map((f) =>
            describe(f.name, f.type, depth + 1),
          );
        }
      }
      return field;
    }
    return fields.map((field) => describe(field.name, field.type));
  } catch {
    return null;
  }
}

export function readActionJson(
  text: string,
  label = translate("account.actionLabel"),
) {
  try {
    return JSON.parse(text, (_, value) => {
      if (
        typeof value === "number" &&
        (!Number.isFinite(value) ||
          (Number.isInteger(value) && !Number.isSafeInteger(value)))
      )
        throw new Error("Unsafe JSON number");
      return value;
    });
  } catch {
    throw new Error(translate("account.invalidActionJson", { label }));
  }
}

// WharfKit parses numeric prefixes, so reject partial numbers before review.
function decimal(value: unknown, type: string) {
  const number =
    typeof value === "string" &&
    /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)
      ? Number(value)
      : value;
  if (
    typeof number !== "number" ||
    !Number.isFinite(type === "float32" ? Math.fround(number) : number)
  )
    throw new Error(translate("account.expectedDecimal", { type }));
  return number;
}

function parseValue(
  field: ContractField,
  input: unknown,
  allowTextBoolean = false,
): unknown {
  if (input == null || input === "") {
    if (input === "" && field.allowEmpty) return "";
    if (field.optional) return null;
    throw new Error(translate("account.fieldRequired", { name: field.name }));
  }
  if (field.kind === "bool") {
    if (typeof input === "boolean") return input;
    if (allowTextBoolean && (input === "true" || input === "1")) return true;
    if (allowTextBoolean && (input === "false" || input === "0")) return false;
    throw new Error(translate("account.booleanRequired", { name: field.name }));
  }
  if (field.kind === "text") {
    if (field.baseType === "float32" || field.baseType === "float64")
      return decimal(input, field.baseType);
    if (
      typeof input !== "string" &&
      (typeof input !== "number" || field.baseType === "string")
    )
      throw new Error(
        translate("account.invalidFieldValue", { name: field.name }),
      );
    return input;
  }
  const value =
    typeof input === "string" ? readActionJson(input, field.name) : input;
  // An untagged string such as "true" can change type when a draft is reparsed.
  if (
    field.variant &&
    (!Array.isArray(value) ||
      value.length !== 2 ||
      typeof value[0] !== "string")
  )
    throw new Error(translate("account.variantFormat", { name: field.name }));
  if (field.item) {
    if (
      !Array.isArray(value) ||
      (field.size != null && value.length !== field.size)
    )
      throw new Error(
        translate("account.invalidArray", {
          name: field.name,
          type: field.type,
        }),
      );
    return value.map((item) => parseValue(field.item, item));
  }
  if (field.fields) return parseActionData(field.fields, value, false);
  return value;
}

export function parseActionData(
  fields: ContractField[],
  inputs: Record<string, unknown>,
  allowTextBoolean = true,
) {
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs))
    throw new Error(translate("account.objectRequired"));
  const unknown = Object.keys(inputs).find(
    (name) => !fields.some((field) => field.name === name),
  );
  if (unknown !== undefined)
    throw new Error(translate("account.unknownField", { unknown }));
  let omittedExtension = false;
  return Object.fromEntries(
    fields.map((field) => {
      const value = parseValue(
        field,
        Object.prototype.hasOwnProperty.call(inputs, field.name)
          ? inputs[field.name]
          : undefined,
        allowTextBoolean,
      );
      if (omittedExtension && value != null)
        throw new Error(
          translate("account.missingExtension", { name: field.name }),
        );
      omittedExtension ||= field.extension && value == null;
      return [field.name, value];
    }),
  );
}

// WharfKit otherwise encodes anything other than literal true as false, including "true".
class StrictBoolean extends UInt8 {
  static abiName = "bool";
  static toABI(value: unknown, encoder: ABIEncoder) {
    if (typeof value !== "boolean")
      throw new Error(translate("account.booleanExpected"));
    encoder.writeByte(value ? 1 : 0);
  }
}

// Variants and deeply nested fields can come directly from JSON.
const strictFloats = [Float32, Float64].map(
  (type) =>
    ({
      abiName: type.abiName,
      toABI(value: unknown, encoder: ABIEncoder) {
        encoder.writeFloat(decimal(value, type.abiName), type.byteWidth);
      },
    }) as ABISerializableConstructor,
);

export const strictActionTypes = [StrictBoolean, ...strictFloats];

export function validateActionData(
  abi: ABI,
  action: string,
  data: Record<string, unknown>,
) {
  Serializer.encode({
    abi,
    type: abi.getActionType(action),
    object: data,
    customTypes: [...abiEncodingTypes, ...strictActionTypes],
  });
}

export function initial(field: ContractField): unknown {
  if (field.item) return [];
  if (field.fields) return emptyDraft(field.fields);
  return "";
}

export function emptyDraft(fields: ContractField[]): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((field) => [field.name, field.optional ? null : initial(field)]),
  );
}
