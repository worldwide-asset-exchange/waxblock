import { ABI, Serializer } from "@wharfkit/antelope";
import { afterEach, expect, test, vi } from "vitest";
import { decodeProposal, serializeProposalActions } from "./multisig";

afterEach(() => vi.unstubAllGlobals());

const endpoint = "https://chain.example";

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
