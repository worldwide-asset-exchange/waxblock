// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { test, expect } from "vitest";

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
