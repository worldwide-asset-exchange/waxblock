import { ABI, Serializer, Transaction } from "@wharfkit/antelope";
import { afterEach, expect, test, vi } from "vitest";

import { actionFields } from "./contract-action";
import { decodeProposal, serializeProposalActions } from "./multisig";

afterEach(() => vi.unstubAllGlobals());

const endpoint = "https://chain.example";
const sample = { account: "example", name: "sample", authorization: [] };

const packTransaction = (data: string) =>
  Serializer.encode({
    object: Transaction.from({
      expiration: "2026-12-01T00:00:00",
      ref_block_num: 0,
      ref_block_prefix: 0,
      actions: [{ ...sample, data }],
    }),
  }).hexString;

const mockContractAbi = (abi: ABI) => {
  const fetchAbi = vi.fn(async () =>
    Response.json({
      account_name: "example",
      code_hash: "00".repeat(32),
      abi_hash: "00".repeat(32),
      abi: Buffer.from(Serializer.encode({ object: abi }).array).toString(
        "base64",
      ),
    }),
  );
  vi.stubGlobal("fetch", fetchAbi);
  return fetchAbi;
};

test("reads and re-encodes an existing proposal with numeric booleans and a large uint64", async () => {
  const abi = ABI.from({
    types: [{ new_type_name: "flag", type: "bool" }],
    actions: [{ name: "record", type: "record", ricardian_contract: "" }],
    structs: [
      {
        name: "record",
        base: "",
        fields: [
          { name: "rows", type: "flag[]" },
          { name: "id", type: "uint64" },
          { name: "payload", type: "bytes" },
        ],
      },
    ],
  });
  const fetchAbi = mockContractAbi(abi);

  const packed =
    "000E0E6B0A0005000000000000000200000040C52A4D5700000000A44B91BA010000000000855C3400000000A8ED32320E020100FFFFFFFFFFFFFFFF02CAFE00000040C52A4D5700000000A44B91BA010000000000855C3400000000A8ED32320E020100FFFFFFFFFFFFFFFF02CAFE00";
  const action = {
    account: "example",
    name: "record",
    authorization: [{ actor: "alice", permission: "active" }],
    data: { rows: [true, false], id: "18446744073709551615", payload: "CAFE" },
  };
  const serialized = { ...action, data: "020100FFFFFFFFFFFFFFFF02CAFE" };

  const proposal = await decodeProposal(packed, endpoint);
  expect(proposal.expiration).toBe("2026-12-01T00:00:00.000");
  expect(proposal.actions).toEqual([action, action]);
  expect(fetchAbi).toHaveBeenCalledOnce();

  const edited = { ...action, data: { ...action.data, rows: [1, 0] } };
  expect(
    await serializeProposalActions([edited, ...proposal.actions], endpoint),
  ).toEqual([serialized, serialized, serialized]);
  expect(fetchAbi).toHaveBeenCalledTimes(2);
});

test("keeps the raw JSON representation of an existing proposal", async () => {
  const fields = [
    ["uint64", "42"],
    ["int64", "-42"],
    ["uint128", "9007199254740991"],
    ["int128", "-9007199254740991"],
    ["float32", 1.25],
    ["float64", 2.5],
    ["float128", "00112233445566778899AABBCCDDEEFF"],
    ["time_point", "2026-12-01T00:00:00.123"],
    ["time_point_sec", "2026-12-01T00:00:00.000"],
    ["block_timestamp_type", "2026-12-01T00:00:00.500"],
    ["checksum160", "AB".repeat(20)],
    ["checksum256", "AB".repeat(32)],
    ["checksum512", "AB".repeat(64)],
    ["bytes", "CAFE"],
    ["bool", true],
    ["varint32", -42],
  ] as const;
  mockContractAbi(
    ABI.from({
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
      structs: [
        {
          name: "sample",
          base: "",
          fields: fields.map(([type], index) => ({
            name: `field${index}`,
            type,
          })),
        },
      ],
    }),
  );

  const actionHex =
    "2A00000000000000D6FFFFFFFFFFFFFFFFFFFFFFFFFF1F000000000000000000010000000000E0FFFFFFFFFFFFFFFFFF0000A03F000000000000044000112233445566778899AABBCCDDEEFF7860213587610600000E0E6B01954165" +
    "AB".repeat(116) +
    "02CAFE0153";
  const packed =
    `000E0E6B0A00050000000000000100000040C52A4D5700000000A858A5C100D501${actionHex}` +
    `0100000040C52A4D5700000000A858A5C1010000000000855C3400000000A8ED3232D501${actionHex}01030002ABCD`;

  const proposal = await decodeProposal(packed, endpoint);
  expect(proposal).toMatchObject({
    expiration: "2026-12-01T00:00:00.000",
    context_free_actions: [{ data: actionHex }],
    transaction_extensions: [3, "ABCD"],
  });
  expect(proposal.actions[0].data).toEqual(
    Object.fromEntries(
      fields.map(([, value], index) => [`field${index}`, value]),
    ),
  );
  expect(await serializeProposalActions(proposal.actions, endpoint)).toEqual([
    { ...proposal.actions[0], data: actionHex },
  ]);
});

test("rejects ambiguous names and fractional integers inside ABI structs and aliases", async () => {
  mockContractAbi(
    ABI.from({
      types: [{ new_type_name: "recipient", type: "name" }],
      structs: [
        {
          name: "sample",
          base: "",
          fields: [{ name: "details", type: "details" }],
        },
        {
          name: "details",
          base: "",
          fields: [
            { name: "to", type: "recipient" },
            { name: "count", type: "uint8" },
          ],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );

  await expect(
    serializeProposalActions(
      [{ ...sample, data: { details: { to: "alice0", count: 1 } } }],
      endpoint,
    ),
  ).rejects.toThrow("Invalid Antelope name: alice0");
  await expect(
    serializeProposalActions(
      [{ ...sample, data: { details: { to: "alice", count: 1.5 } } }],
      endpoint,
    ),
  ).rejects.toThrow("Expected an integer for uint8");
});

test("copies omitted array extensions, wide variant indices, and far-future dates", async () => {
  const types = Array.from({ length: 129 }, (_, index) => ({
    new_type_name: `choice${index}`,
    type: "uint8",
  }));
  mockContractAbi(
    ABI.from({
      types: [
        ...types,
        { new_type_name: "extra_alias", type: "extra_type" },
        { new_type_name: "extra_type", type: "name[]$" },
      ],
      structs: [
        {
          name: "sample",
          base: "",
          fields: [
            { name: "timestamp", type: "time_point" },
            { name: "choice", type: "choice" },
            { name: "extra", type: "extra_alias" },
          ],
        },
      ],
      variants: [
        {
          name: "choice",
          types: types.map(({ new_type_name }) => new_type_name),
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );

  // EOSJS bytes for 2300-01-01 and variant index 128 with payload 42.
  const data = "00C0ECE449FF240080012A";
  const proposal = await decodeProposal(packTransaction(data), endpoint);
  expect(proposal.actions[0].data).toEqual({
    timestamp: "2300-01-01T00:00:00.000",
    choice: ["choice128", 42],
  });
  expect(await serializeProposalActions(proposal.actions, endpoint)).toEqual([
    { ...sample, data },
  ]);
});

test("passes through pre-serialized action data even when the ABI is unavailable", async () => {
  const fetchAbi = vi.fn();
  vi.stubGlobal("fetch", fetchAbi);
  const action = { ...sample, data: "cAfE" };
  expect(await serializeProposalActions([action], endpoint)).toEqual([action]);
  expect(fetchAbi).not.toHaveBeenCalled();
});

test("preserves an explicit null in an optional binary extension", async () => {
  mockContractAbi(
    ABI.from({
      types: [{ new_type_name: "optional", type: "uint8?" }],
      structs: [
        {
          name: "sample",
          base: "",
          fields: [
            { name: "required", type: "uint8" },
            { name: "optional", type: "optional$" },
            { name: "extra", type: "uint8$" },
          ],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  const data = "010002";
  const proposal = await decodeProposal(packTransaction(data), endpoint);
  expect(proposal.actions[0].data).toEqual({
    required: 1,
    optional: null,
    extra: 2,
  });
  expect(await serializeProposalActions(proposal.actions, endpoint)).toEqual([
    { ...sample, data },
  ]);
});

test("rejects an omitted nested extension before later bytes", async () => {
  mockContractAbi(
    ABI.from({
      structs: [
        {
          name: "sample",
          base: "",
          fields: [
            { name: "details", type: "details" },
            { name: "other", type: "uint8" },
          ],
        },
        {
          name: "details",
          base: "",
          fields: [
            { name: "value", type: "uint8" },
            { name: "extra", type: "name[]$" },
          ],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  await expect(
    serializeProposalActions(
      [{ ...sample, data: { details: { value: 42 }, other: 10 } }],
      endpoint,
    ),
  ).rejects.toThrow("Binary extensions can only be omitted at the end");
});

test("validates the name in extended assets and accepts legacy asset spacing", async () => {
  mockContractAbi(
    ABI.from({
      structs: [
        {
          name: "sample",
          base: "",
          fields: [{ name: "asset", type: "extended_asset" }],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  const action = (quantity: string, contract: string) => ({
    ...sample,
    data: { asset: { quantity, contract } },
  });
  await expect(
    serializeProposalActions(
      [action("1.00000000 WAX", "eosio.token0")],
      endpoint,
    ),
  ).rejects.toThrow("Invalid Antelope name: eosio.token0");
  const [standard, spaced, unspaced] = await serializeProposalActions(
    [
      action("1 WAX", "eosio.token"),
      action(" 1   WAX ", "eosio.token"),
      action("1WAX", "eosio.token"),
    ],
    endpoint,
  );
  expect(spaced).toEqual(standard);
  expect(unspaced).toEqual(standard);
});

test("rejects unsafe numeric integers and keeps full-width decimal strings", async () => {
  mockContractAbi(
    ABI.from({
      structs: [
        {
          name: "sample",
          base: "",
          fields: [{ name: "value", type: "uint64" }],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  for (const value of [NaN, 9007199254740992]) {
    await expect(
      serializeProposalActions([{ ...sample, data: { value } }], endpoint),
    ).rejects.toThrow("Expected an integer for uint64");
  }
  expect(
    await serializeProposalActions(
      [{ ...sample, data: { value: "9007199254740993" } }],
      endpoint,
    ),
  ).toEqual([{ ...sample, data: "0100000000002000" }]);
});

test("encodes float text with the legacy numeric conversion", async () => {
  mockContractAbi(
    ABI.from({
      structs: [
        {
          name: "sample",
          base: "",
          fields: [
            { name: "small", type: "float32" },
            { name: "large", type: "float64" },
          ],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  const [hex, blank, invalid] = await serializeProposalActions(
    ["0x10", "", "foo"].map((value) => ({
      ...sample,
      data: { small: value, large: value },
    })),
    endpoint,
  );
  expect(hex.data).toBe("000080410000000000003040");
  expect(blank.data).toBe("000000000000000000000000");
  expect(invalid.data).toBe("0000C07F000000000000F87F");
});

test("revalidates edited explorer JSON variants before packing a proposal", async () => {
  const abi = ABI.from({
    actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    structs: [
      { name: "sample", base: "", fields: [{ name: "value", type: "choice" }] },
    ],
    variants: [
      { name: "choice", types: ["float32", "float64", "string", "bool"] },
    ],
  });
  mockContractAbi(abi);
  const actionStruct = { fields: actionFields(abi, "sample") };
  const pack = (value: string) =>
    serializeProposalActions(
      [{ ...sample, actionStruct, data: { value } }],
      endpoint,
    );
  await expect(pack('["float32","1e60"]')).rejects.toThrow("finite decimal");
  await expect(pack('["float64","1.25abc"]')).rejects.toThrow("finite decimal");
  await expect(pack('"true"')).rejects.toThrow("specify the variant");
  await expect(pack('["string","true"]')).resolves.toEqual([
    { ...sample, data: "020474727565" },
  ]);
  await expect(pack('["float64","1.25"]')).resolves.toEqual([
    { ...sample, data: "01000000000000F43F" },
  ]);
});

test("omits a null array extension whose elements are optional", async () => {
  mockContractAbi(
    ABI.from({
      types: [{ new_type_name: "optional_item", type: "uint8?" }],
      structs: [
        {
          name: "sample",
          base: "",
          fields: [
            { name: "required", type: "uint8" },
            { name: "items", type: "optional_item[]$" },
          ],
        },
      ],
      actions: [{ name: "sample", type: "sample", ricardian_contract: "" }],
    }),
  );
  expect(
    await serializeProposalActions(
      [{ ...sample, data: { required: 1, items: null } }],
      endpoint,
    ),
  ).toEqual([{ ...sample, data: "01" }]);
});
