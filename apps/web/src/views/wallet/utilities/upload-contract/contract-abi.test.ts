import { expect, test } from "vitest";

import { packContractAbi } from "./contract-abi";

test("packs contract ABI JSON in the legacy wire format", () => {
  const abi = {
    version: "eosio::abi/1.2",
    types: [{ new_type_name: "flag", type: "bool" }],
    structs: [
      {
        name: "record",
        base: "",
        fields: [
          { name: "rows", type: "flag[]" },
          { name: "id", type: "uint64" },
        ],
      },
    ],
    actions: [{ name: "record", type: "record", ricardian_contract: "" }],
    error_messages: [
      { error_code: "9223372036854775808", error_msg: "legacy error" },
    ],
    abi_extensions: [{ tag: 29, value: "1234ABCD" }],
    variants: [{ name: "value", types: ["string", "uint64"] }],
    action_results: [{ name: "record", result_type: "bool" }],
    kv_tables: {
      voters: {
        type: "record",
        primary_index: { name: "id", type: "uint64" },
        secondary_indices: { byflag: { type: "bool" } },
      },
    },
  };

  expect(packContractAbi(JSON.stringify(abi))).toBe(
    "0E656F73696F3A3A6162692F312E320104666C616704626F6F6C01067265636F7264000204726F777306666C61675B5D0269640675696E7436340100000000A44B91BA067265636F72640000000100000000000000800C6C6567616379206572726F72011D00041234ABCD010576616C75650206737472696E670675696E7436340100000000A44B91BA04626F6F6C0100000000E0AB32DD067265636F726400000000000040720675696E74363401000000003013973F04626F6F6C",
  );
  expect(packContractAbi("00AB")).toBe("00AB");
});

test.each(["12345678", "{}", "[]", "true"])(
  "preserves non-ABI input %s",
  (input) => expect(packContractAbi(input)).toBe(input),
);

test("accepts the quoted hex written by Download ABI", () => {
  expect(packContractAbi('"0E656F73696F"')).toBe("0E656F73696F");
});

test("packs a KV table with no secondary indexes", () => {
  const primaryIndex = { type: "uint64", name: "id" };
  const abi = JSON.stringify({
    version: "eosio::abi/1.2",
    kv_tables: { voters: { type: "record", primary_index: primaryIndex } },
  });
  const withEmptyIndexes = JSON.stringify({
    version: "eosio::abi/1.2",
    kv_tables: {
      voters: {
        type: "record",
        primary_index: primaryIndex,
        secondary_indices: {},
      },
    },
  });
  expect(packContractAbi(abi)).toMatch(/^[\dA-F]+$/);
  expect(packContractAbi(abi)).toBe(packContractAbi(withEmptyIndexes));
});

test("rejects an ABI with a malformed action name instead of encoding a different name", () => {
  const abi = JSON.stringify({
    version: "eosio::abi/1.2",
    actions: [{ name: "sample0", type: "sample", ricardian_contract: "" }],
  });
  expect(packContractAbi(abi)).toBe(abi);
});

test("rejects an ABI with a fractional error code", () => {
  const abi = JSON.stringify({
    version: "eosio::abi/1.2",
    error_messages: [{ error_code: 1.5, error_msg: "invalid ABI" }],
  });
  expect(packContractAbi(abi)).toBe(abi);
});
