import { ABI, Serializer } from "@wharfkit/antelope";

import { abiEncodingTypes } from "../../../../app/utilities/abi-encoding";

type ContractAbi = Partial<ABI.Def> & {
  kv_tables?: Record<
    string,
    {
      type: string;
      primary_index: { name: string; type: string };
      secondary_indices?: Record<string, { type: string }>;
    }
  >;
};

// The on-chain ABI definition includes fields that WharfKit's ABI class omits.
const abiDefinition = ABI.from({
  structs: Object.entries({
    abi_def: {
      version: "string",
      types: "type_def[]",
      structs: "struct_def[]",
      actions: "action_def[]",
      tables: "table_def[]",
      ricardian_clauses: "clause_pair[]",
      error_messages: "error_message[]",
      abi_extensions: "extension[]",
      variants: "variant_def[]$",
      action_results: "action_result[]$",
      kv_tables: "kv_table[]$",
    },
    type_def: { new_type_name: "string", type: "string" },
    field_def: { name: "string", type: "string" },
    struct_def: { name: "string", base: "string", fields: "field_def[]" },
    action_def: { name: "name", type: "string", ricardian_contract: "string" },
    table_def: {
      name: "name",
      index_type: "string",
      key_names: "string[]",
      key_types: "string[]",
      type: "string",
    },
    clause_pair: { id: "string", body: "string" },
    error_message: { error_code: "uint64", error_msg: "string" },
    extension: { tag: "uint16", value: "bytes" },
    variant_def: { name: "string", types: "string[]" },
    action_result: { name: "name", result_type: "string" },
    primary_index: { name: "name", type: "string" },
    secondary_index: { name: "name", type: "string" },
    kv_table: {
      name: "name",
      type: "string",
      primary_index: "primary_index",
      secondary_indices: "secondary_index[]",
    },
  }).map(([name, fields]) => ({
    name,
    base: "",
    fields: Object.entries(fields).map(([name, type]) => ({ name, type })),
  })),
});

export const packContractAbi = (text: string) => {
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === "string" && /^(?:[\da-f]{2})*$/i.test(parsed)) {
      return parsed;
    }
    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      !("version" in parsed) ||
      typeof parsed.version !== "string"
    ) {
      return text;
    }
    const abi = parsed as ContractAbi;
    const fields = abiDefinition.getStruct("abi_def").fields;
    const object = Object.fromEntries(
      fields.map(({ name }) => [name, abi[name] || []]),
    );
    object.kv_tables = Object.entries(abi.kv_tables || {}).map(
      ([name, table]) => ({
        ...table,
        name,
        secondary_indices: Object.entries(table.secondary_indices ?? {}).map(
          ([indexName, index]) => ({ ...index, name: indexName }),
        ),
      }),
    );
    return Serializer.encode({
      abi: abiDefinition,
      type: "abi_def",
      object,
      customTypes: abiEncodingTypes,
    }).hexString.toUpperCase();
  } catch {
    return text;
  }
};
