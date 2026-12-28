// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { test, expect, vi } from "vitest";

import type { ChainAction } from "../../../types/blockchain";
import DisplayActionData from "./display-action-data";

function actionText(action: ChainAction) {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <MemoryRouter>
      <DisplayActionData action={action} />
    </MemoryRouter>,
  );
  return container.textContent;
}

test("hashes the packed ABI bytes for eosio::setabi", () => {
  expect(
    actionText({
      account: "eosio",
      name: "setabi",
      data: { account: "alice", abi: "0080ff" },
    }),
  ).toContain(
    "SHA256: 5240672d7b51756b829ad0ef8d9468b7a078afa2f410484fd3892dab47becb72",
  );
});

test.each([
  {
    name: "setabi",
    data: {
      abi: "0e656f73696f3a3a6162692f312e31010269640675696e7436340000000000000000",
    },
    filename: "alice.abi",
    mime: "application/json",
  },
  {
    name: "setcode",
    data: { code: "0061736d01000000000201ff" },
    filename: "alice.wasm",
    mime: "application/wasm",
  },
])(
  "downloads decoded $filename from $name",
  async ({ name, data, filename, mime }) => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const url = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:contract");
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    try {
      const action = {
        account: "eosio",
        name,
        data: { account: "alice", ...data },
      };
      vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
      await act(async () => root.render(<DisplayActionData action={action} />));
      await act(async () => container.querySelector("button")!.click());
      expect(click.mock.contexts[0]).toMatchObject({
        download: filename,
        href: "blob:contract",
      });
      const blob = url.mock.calls[0][0] as Blob;
      expect(blob.type).toBe(mime);
      if (name === "setabi") {
        expect(JSON.parse(await blob.text())).toMatchObject({
          version: "eosio::abi/1.1",
          types: [{ new_type_name: "id", type: "uint64" }],
        });
      } else {
        expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([
          0, 97, 115, 109, 1, 0, 0, 0, 0, 2, 1, 255,
        ]);
      }
    } finally {
      await act(async () => root.unmount());
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  },
);

test("shows the exact byte count for a RAM purchase", () => {
  expect(
    actionText({
      account: "eosio",
      name: "buyrambytes",
      data: { payer: "alice", receiver: "bob", bytes: 4096 },
    }),
  ).toBe("alice bought 4096 bytes of RAM for bob");
});

test.each([
  {
    account: "eosio",
    name: "voteproducer",
    data: { voter: "alice", proxy: "", producers: null },
  },
  {
    account: "eosio.msig",
    name: "propose",
    data: { proposer: "alice", proposal_name: "pay", trx: {}, requested: [] },
  },
  {
    account: "delphioracle",
    name: "write",
    data: { owner: "alice", quotes: [{ pair: null, value: 123 }] },
  },
] satisfies ChainAction[])(
  "falls back to available fields for incomplete $name data",
  (action) => {
    expect(actionText(action)).toContain("alice");
  },
);
