import { ABI } from "@wharfkit/antelope";
import { expect, test } from "vitest";

import {
  actionFields,
  parseActionData,
  validateActionData,
} from "./contract-action";

const abi = ABI.from({
  actions: [{ name: "update", type: "payload", ricardian_contract: "" }],
  types: [
    { new_type_name: "payload", type: "update_args" },
    { new_type_name: "enabled", type: "bool" },
    { new_type_name: "asset_ids", type: "uint64[]" },
  ],
  structs: [
    {
      name: "base",
      base: "",
      fields: [
        { name: "owner", type: "name" },
        { name: "id", type: "uint64" },
      ],
    },
    {
      name: "update_args",
      base: "base",
      fields: [
        { name: "active", type: "enabled" },
        { name: "assets", type: "asset_ids" },
        { name: "flags", type: "bool[]" },
        { name: "memo", type: "string" },
        { name: "delegate", type: "name?" },
        { name: "note", type: "string?" },
        { name: "weight", type: "float32" },
      ],
    },
  ],
});
const inputs = {
  owner: "alice",
  id: "18446744073709551615",
  active: "false",
  assets: '["9007199254740993"]',
  flags: "[true,false]",
  memo: "null",
  delegate: null,
  note: "",
  weight: "1.25",
};

test("inherits fields and preserves typed data through multisig draft edits", () => {
  const fields = actionFields(abi, "update");
  expect(fields.map((field) => field.name)).toEqual(Object.keys(inputs));
  const data = parseActionData(fields, inputs);
  expect(data).toEqual({
    ...inputs,
    active: false,
    assets: ["9007199254740993"],
    flags: [true, false],
    weight: 1.25,
  });
  validateActionData(abi, "update", data);
  const edited = parseActionData(fields, {
    ...data,
    active: "true",
    memo: "123",
    owner: "",
    note: null,
  });
  expect(edited).toEqual({
    ...data,
    active: true,
    memo: "123",
    owner: "",
    note: null,
  });
  validateActionData(abi, "update", edited);
});

test.each([
  { owner: "INVALID" },
  { id: "18446744073709551616" },
  { active: "yes" },
  { weight: "1,000.5" },
  { weight: "1e60" },
  { assets: "[9007199254740993]" },
  { assets: "not JSON" },
  { flags: '["false"]' },
])("blocks invalid or lossy action data %j", (patch) => {
  expect(() =>
    validateActionData(
      abi,
      "update",
      parseActionData(actionFields(abi, "update"), { ...inputs, ...patch }),
    ),
  ).toThrow();
});

test("distinguishes a zero-argument action from missing or cyclic types", () => {
  const partial = ABI.from({
    actions: ["empty", "missing", "cycle"].map((name) => ({
      name,
      type: name,
      ricardian_contract: "",
    })),
    structs: [{ name: "empty", base: "", fields: [] }],
    types: [{ new_type_name: "cycle", type: "cycle" }],
  });
  expect(actionFields(partial, "empty")).toEqual([]);
  expect(actionFields(partial, "missing")).toBeNull();
  expect(actionFields(partial, "cycle")).toBeNull();
});

test("does not shift a later value into an omitted binary extension", () => {
  const extensions = ABI.from({
    actions: [{ name: "update", type: "update", ricardian_contract: "" }],
    structs: [
      {
        name: "update",
        base: "",
        fields: [
          { name: "first", type: "uint64$" },
          { name: "second", type: "uint64$" },
        ],
      },
    ],
  });
  const fields = actionFields(extensions, "update");
  expect(() => parseActionData(fields, { first: "", second: "1" })).toThrow(
    /extensions/,
  );
  validateActionData(
    extensions,
    "update",
    parseActionData(fields, { first: "1", second: "" }),
  );
});
